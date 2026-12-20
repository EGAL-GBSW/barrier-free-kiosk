import { resolveRecommendation } from "../menu/recommendation"
import { useCallback, useEffect, useRef, useState } from "react"
import { analyzeVoice, closeVoiceSession, quoteVoiceOrder } from "../../api/client"
import { lineKey, MENUS, total } from "../menu/menuData"
import { greeting, speakWithCaptions, voiceReply, warmSpeech } from "./koreanSpeech"
import { createSpeechTurn } from "./speechTurn"
import { isCheckoutRequest, readyItems } from "./confirmation"

const ttsUrl = import.meta.env.VITE_TTS_URL
const voice = import.meta.env.VITE_TTS_VOICE || "F2"

function stopRecognition(job) {
    job.recognition?.stop()
    job.recognition = null
}

function stopJob(job) {
    stopRecognition(job)
    job.speech?.abort()
    void job.audio?.close().catch(() => {})
    if (!job.request) job.controller.abort()
    // 중계 요청이 진행 중이면 원격 세션 변경이 끝난 뒤 정리합니다.
    void Promise.resolve(job.request).finally(() => closeVoiceSession(job.id)).catch(() => {})
}

function mergeOrder(touchCart, aiItems) {
    const merged = new Map()
    for (const item of [...touchCart, ...aiItems.map(({ menuId, ...options }) => ({ id: menuId, ...options }))]) {
        if (!MENUS.some(({ id }) => id === item.id) || !Number.isInteger(item.quantity) || item.quantity < 1) {
            throw new Error("음성 주문의 메뉴와 수량을 확인할 수 없어요.")
        }
        const key = lineKey(item.id, item)
        const quantity = (merged.get(key)?.quantity || 0) + item.quantity
        merged.set(key, { ...item, quantity, key })
    }
    return [...merged.values()]
}

export function useAiVoiceOrder({ cart, orderType, onCheckoutReady, onRecommend }) {
    const [speechStatus, setSpeechStatus] = useState("")
    const [phase, setPhase] = useState("idle")
    const [transcript, setTranscript] = useState("")
    const [draft, setDraft] = useState("")
    const jobRef = useRef(null)
    const context = useRef({ cart, orderType, onCheckoutReady, onRecommend })
    useEffect(() => { context.current = { cart, orderType, onCheckoutReady, onRecommend } }, [cart, orderType, onCheckoutReady, onRecommend])

    const stopListening = useCallback(() => {
        const job = jobRef.current
        jobRef.current = null
        if (job) stopJob(job)
        setDraft("")
        setPhase("idle")
        setTranscript("")
        setSpeechStatus("")
    }, [])

    useEffect(() => () => {
        const job = jobRef.current
        jobRef.current = null
        if (job) stopJob(job)
    }, [])

    async function speakAndListen(job, message) {
        if (jobRef.current !== job) return
        setPhase("preparing")
        setSpeechStatus("")
        const speech = new AbortController()
        job.speech = speech
        try {
            await speakWithCaptions({
                context: job.audio, url: ttsUrl, voice, message, signal: speech.signal,
                onCaption: (line) => {
                    job.lastQuestion = line
                    setPhase("speaking")
                    setSpeechStatus(line)
                },
            })
        } catch {
            if (speech.signal.aborted || jobRef.current !== job) return
            speech.abort()
            job.speech = null
            setPhase("retry")
            setSpeechStatus(message + " 화면을 확인하고 다시 말하기를 눌러 주세요.")
            return
        }
        if (speech.signal.aborted || jobRef.current !== job) return
        job.speech = null
        listen(job, true)
    }

    async function checkout(job, items) {
        setPhase("checkout")
        const { cart, orderType } = context.current
        const lines = mergeOrder(cart, items)
        job.request = quoteVoiceOrder(orderType, lines)
        const quote = await job.request
        if (jobRef.current !== job) return
        if (cart !== context.current.cart || orderType !== context.current.orderType) {
            throw new Error("장바구니가 바뀌었어요. 주문을 다시 확인해 주세요.")
        }
        if (total(lines) !== quote.totalPrice) {
            throw new Error("안내 금액과 화면의 가격이 달라요. 메뉴 가격을 확인해 주세요.")
        }
        context.current.onCheckoutReady(lines)
        stopListening()
    }

    async function processText(job, text) {
        job.busy = true
        setTranscript(text)
        setSpeechStatus("")
        const wantsCheckout = isCheckoutRequest(text)
        try {
            // 명확한 결제 요청은 직전의 완성된 주문으로 곧장 견적을 조회한다.
            if (wantsCheckout && job.items) {
                await checkout(job, job.items)
                return
            }
            // 새 발화가 변경 요청일 수 있으므로 이전 주문으로 진행하지 않는다.
            job.items = null
            setPhase("analyzing")
            job.request = analyzeVoice(job.id, text, job.controller.signal)
            const { result } = await job.request
            if (jobRef.current !== job) return
            const signature = JSON.stringify(result.cart)
            const recommendation = resolveRecommendation(result, text, {
                allowLocal: signature === (job.lastCartSignature ?? "[]"),
            })
            job.lastCartSignature = signature
            if (recommendation) {
                context.current.onRecommend?.(recommendation)
            } else if (result.next_action === "ask_clarification" && !result.pending &&
                Object.keys(result.menu_preferences || {}).length) {
                context.current.onRecommend?.({ menuIds: [], keywords: [], source: "ai" })
            }
            setDraft(result.cart.map((line) => line.quantity == null
                ? `${line.menu} 수량 확인 중` : `${line.menu} ${line.quantity}개`).join(", "))
            job.items = readyItems(result)
            if (job.items && (result.next_action === "request_quote" || wantsCheckout)) {
                await checkout(job, job.items)
                return
            }
            void speakAndListen(job, voiceReply(result, job.items))
        } catch (error) {
            if (jobRef.current !== job) return
            setPhase("retry")
            setSpeechStatus(error.message + " 다시 말하기를 눌러 주세요.")
        } finally {
            job.request = null
            job.busy = false
        }
    }

    function listen(job, keepMessage = false) {
        if (jobRef.current !== job || job.recognition || job.speech || job.busy) return
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
        if (!SpeechRecognition) {
            setPhase("retry")
            setSpeechStatus("Chrome에서 열거나 터치 주문을 이용해 주세요.")
            return
        }
        setPhase("starting")
        setTranscript("")
        if (!keepMessage) setSpeechStatus(job.lastQuestion || "")
        job.recognition = createSpeechTurn(SpeechRecognition, {
            onStart: () => setPhase("listening"),
            onTranscript: setTranscript,
            onText: (text) => {
                job.recognition = null
                job.lastQuestion = ""
                void processText(job, text)
            },
            onRetry: (message) => {
                job.recognition = null
                setPhase("retry")
                setSpeechStatus(message)
            },
        })
        job.recognition.start()
    }

    function toggleListen() {
        const firstTurn = !jobRef.current
        if (firstTurn) {
            jobRef.current = { id: crypto.randomUUID(), controller: new AbortController() }
        }
        const job = jobRef.current
        if (ttsUrl && window.AudioContext) {
            // 사용자 클릭 시점에 오디오를 활성화해야 비동기 합성 후에도 재생할 수 있다.
            try {
                if (!job.audio) {
                    job.audio = new window.AudioContext()
                    void warmSpeech(job.audio, ttsUrl, voice, job.controller.signal)
                }
                if (job.audio.state === "suspended") void job.audio.resume().catch(() => {})
            } catch { /* 브라우저 음성 사용 */ }
        }
        if (firstTurn) {
            void speakAndListen(job, greeting)
            return
        }
        if (job.recognition) {
            stopRecognition(job)
            setPhase("retry")
            setSpeechStatus("음성 인식을 멈췄어요. 준비되시면 이어서 말씀해 주세요.")
            return
        }
        listen(job)
    }

    return { listening: phase === "listening", speechStatus, phase, transcript, draft, toggleListen, stopListening }
}
