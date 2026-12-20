/** 기기에 설치된 한국어 음성을 우선 사용한다. 음성 품질은 브라우저와 OS에 따라 다르다. */
export function makeKoreanUtterance(message, synthesis, Utterance) {
    if (!synthesis || !Utterance) return null
    const utterance = new Utterance(message)
    utterance.lang = "ko-KR"
    utterance.rate = 0.9
    utterance.pitch = 1
    const voices = synthesis.getVoices?.() || []
    const korean = voices.filter((voice) => /^ko(?:-|$)/i.test(voice.lang))
    utterance.voice = korean.find((voice) => /natural|neural/i.test(voice.name))
        || korean.find((voice) => /google|premium|enhanced|고품질|프리미엄/i.test(voice.name))
        || korean.find((voice) => /yuna|유나/i.test(voice.name))
        || korean.find((voice) => /^ko-kr$/i.test(voice.lang))
        || korean[0]
        || null
    return utterance
}

// 숫자를 그대로 넘기면 일부 음성이 금액을 한 자리씩 읽는다.
function readPrice(value) {
    const units = ["", "십", "백", "천"]
    const group = (number) => String(number).split("").reverse().map((digit, index) => {
        if (digit === "0") return ""
        return (index && digit === "1" ? "" : "영일이삼사오육칠팔구"[digit]) + units[index]
    }).reverse().join("")
    const high = Math.floor(value / 10000)
    return (high ? (high === 1 ? "" : group(high)) + "만" : "") + group(value % 10000)
}

export function spokenKorean(text) {
    const ones = ["", "한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉"]
    const tens = ["", "열", "스물", "서른", "마흔", "쉰", "예순", "일흔", "여든", "아흔"]
    return text.replace(/([\d,]+)원/g, (original, digits) => {
        const value = Number(digits.replaceAll(",", ""))
        return value > 0 && value < 100000000 ? readPrice(value) + " 원" : original
    }).replace(/(?<!\d)([1-9]\d?)\s*(잔|개)/g, (_, count, unit) => {
        const number = Number(count)
        const word = number === 20 ? "스무" : tens[Math.floor(number / 10)] + ones[number % 10]
        return word + " " + unit
    })
}

async function loadSpeech(context, url, voice, text, signal) {
    const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, lang: "ko", voice, speed: 1.08, steps: 8, response_format: "wav" }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(4500)]),
    })
    if (!response.ok || !response.headers.get("content-type")?.startsWith("audio/")) {
        throw new Error("음성을 불러올 수 없어요.")
    }
    return context.decodeAudioData(await response.arrayBuffer())
}

async function playBuffer(context, buffer, signal, onStart) {
    if (context.state !== "running") throw new Error("오디오 재생이 중지됐어요.")
    const source = context.createBufferSource()
    source.buffer = buffer
    source.connect(context.destination)
    const stop = () => source.stop()
    try {
        await new Promise((resolve) => {
            source.onended = resolve
            signal.addEventListener("abort", stop, { once: true })
            source.start()
            onStart()
        })
    } finally {
        signal.removeEventListener("abort", stop)
        source.disconnect()
    }
}

function playBrowserSpeech(text, signal, onStart) {
    const synth = window.speechSynthesis
    const utterance = makeKoreanUtterance(text, synth, window.SpeechSynthesisUtterance)
    if (!utterance) throw new Error("브라우저 음성을 사용할 수 없어요.")
    let cancel
    return new Promise((resolve, reject) => {
        cancel = () => {
            synth.cancel()
            reject(signal.reason)
        }
        signal.addEventListener("abort", cancel, { once: true })
        utterance.onstart = onStart
        utterance.onend = resolve
        utterance.onerror = reject
        synth.speak(utterance)
    }).finally(() => signal.removeEventListener("abort", cancel))
}

export function captions(message) {
    return message.trim().split(/(?<=[.!?。！？])\s+/u)
}

// 문장별로 실제 재생이 시작될 때 자막을 바꾼다. 재생 중에 다음 문장만 미리 합성한다.
export async function speakWithCaptions({ context, url, voice, message, signal, onCaption }) {
    const lines = captions(message)
    const prepare = (line) => context && url && line
        ? prepareSpeech(context, url, voice, line, signal).catch(() => null)
        : null
    let prepared = prepare(lines[0])
    for (const [index, line] of lines.entries()) {
        const buffer = await prepared
        signal.throwIfAborted()
        const onStart = () => {
            if (!signal.aborted) onCaption(line)
        }
        prepared = prepare(lines[index + 1])
        if (buffer && context.state === "running") {
            await playBuffer(context, buffer, signal, onStart)
        } else {
            await playBrowserSpeech(spokenKorean(line), signal, onStart)
        }
    }
}

export const greeting = "원하는 메뉴나 맛을 말씀해 주세요."
const ready = "더 담거나 결제해 주세요."
const questions = [
    ["보통과 큰 사이즈 중 어떤 걸로 드릴까요?", "보통과 큰 사이즈 중 골라 주세요."],
    ["아이스와 핫 중 어떤 걸로 드릴까요?", "아이스로 드릴까요, 핫으로 드릴까요?"],
    ["아이스로만 제공되는데 괜찮으세요?", "아이스만 되는데 괜찮으세요?"],
    ["몇 개로 드릴까요?", "몇 개 드릴까요?"],
    ["샷을 추가하시겠어요?", "샷 추가할까요?"],
]

export function voiceReply(result, complete) {
    const { message, pending, cart } = result
    if (complete && message === "주문을 반영했어요.") return ready
    // 여러 품목이 있거나 별도 안내가 있으면 대상 메뉴와 안내를 그대로 유지한다.
    if (cart.length === 1 && pending?.question === message) {
        const match = questions.find(([ending]) => message.endsWith(ending))
        if (match) return match[1]
    }
    return message
}

// 고정된 안내만 저장한다. 주문별 텍스트는 캐시에 남기지 않는다.
const prompts = [greeting, ready, ...questions.map(([, line]) => line)]
const buffers = new Map()

function prepareSpeech(context, url, voice, line, signal) {
    if (!prompts.includes(line)) return loadSpeech(context, url, voice, spokenKorean(line), signal)
    const key = JSON.stringify([url, voice, line])
    if (!buffers.has(key)) {
        const request = loadSpeech(context, url, voice, line, signal).catch(error => {
            buffers.delete(key)
            throw error
        })
        buffers.set(key, request)
    }
    return buffers.get(key)
}

export async function warmSpeech(context, url, voice, signal) {
    for (const line of prompts) {
        if (signal.aborted) return
        try {
            await prepareSpeech(context, url, voice, line, signal)
        } catch {
            return
        }
    }
}
