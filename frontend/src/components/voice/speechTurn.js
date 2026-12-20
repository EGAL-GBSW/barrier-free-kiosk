// 브라우저가 먼저 인식을 종료해도 처음 정한 대기 시간을 유지한다.
const SILENCE_MS = 15000
const PHRASE_PAUSE_MS = 3000

export function createSpeechTurn(Recognition, { onStart, onTranscript, onText, onRetry }) {
    let current = null
    let closed = false
    let started = false
    let deadline
    let restart
    let prefix = ""
    let finalText = ""

    function release() {
        const mic = current
        current = null
        if (!mic) return
        mic.onstart = mic.onspeechstart = mic.onresult = mic.onerror = mic.onend = null
        try { mic.abort() } catch { /* 이미 종료됨 */ }
    }

    function stop() {
        closed = true
        clearTimeout(deadline)
        clearTimeout(restart)
        release()
    }

    function retry(message) {
        stop()
        onRetry(message)
    }

    function waitForSpeech() {
        clearTimeout(deadline)
        deadline = setTimeout(() => retry("준비되시면 버튼을 눌러 이어서 말씀해 주세요."), SILENCE_MS)
    }

    function reconnect() {
        release()
        prefix = finalText
        restart = setTimeout(start, 150)
    }

    function start() {
        if (closed || current) return
        try {
            const mic = new Recognition()
            current = mic
            mic.lang = "ko-KR"
            mic.interimResults = true
            mic.continuous = true
            mic.onstart = () => {
                if (!started) waitForSpeech()
                started = true
                onStart()
            }
            mic.onspeechstart = waitForSpeech
            mic.onresult = (event) => {
                // 한 인식 세션의 results에는 앞서 확정된 구간도 포함된다.
                const results = Array.from(event.results)
                const part = results.map(result => result[0].transcript.trim()).join(" ").trim()
                if (!part) return
                const text = [prefix, part].filter(Boolean).join(" ")
                onTranscript(text)
                if (results.some(result => !result.isFinal)) {
                    waitForSpeech()
                    return
                }
                finalText = text
                clearTimeout(deadline)
                deadline = setTimeout(() => {
                    stop()
                    onText(text)
                }, PHRASE_PAUSE_MS)
            }
            mic.onerror = ({ error }) => {
                if (error === "no-speech") {
                    reconnect()
                    return
                }
                retry(error === "not-allowed" || error === "service-not-allowed"
                    ? "마이크 권한을 허용한 후 다시 시도해 주세요."
                    : "음성을 인식하지 못했어요. 다시 시도해 주세요.")
            }
            mic.onend = reconnect
            if (deadline === undefined) waitForSpeech()
            mic.start()
        } catch {
            retry("마이크를 시작할 수 없어요. 권한을 확인해 주세요.")
        }
    }

    return { start, stop }
}
