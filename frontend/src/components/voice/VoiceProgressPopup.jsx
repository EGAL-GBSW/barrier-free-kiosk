import "./VoiceProgressPopup.css"

const PHASE_LABEL = {
    starting: "마이크를 켜고 있어요",
    listening: "듣고 있어요",
    analyzing: "주문을 확인하고 있어요",
    preparing: "안내를 준비하고 있어요",
    speaking: "AI가 안내하고 있어요",
    checkout: "주문 금액을 확인하고 있어요",
    retry: "다시 말씀해 주세요",
}

export default function VoiceProgressPopup({ phase, transcript, message, draft, onRetry, onClose }) {
    if (phase === "idle") return null
    const listening = phase === "listening"
    return (
        <aside className="voice-progress-popup" aria-label="음성 주문 진행 상황" data-phase={phase}>
            <header className="voice-progress-header">
                <span className="voice-progress-eyebrow">AI 음성 안내</span>
                <button type="button" className="voice-progress-close" onClick={onClose}>닫기</button>
            </header>
            <div className="voice-progress-main">
                <div role="status" aria-live="polite" aria-atomic="true">
                    <h2 className={listening ? "voice-progress-mic" : undefined}>
                        {listening && <span aria-hidden="true" />}{PHASE_LABEL[phase]}
                    </h2>
                    {message && <p className="voice-caption">{message}</p>}
                </div>
                {phase === "retry" && (
                    <button type="button" className="voice-retry" onClick={onRetry}>
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                            strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                            <rect x="9" y="2" width="6" height="12" rx="3" />
                            <path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6" />
                        </svg>
                        다시 말하기
                    </button>
                )}
            </div>
            <div className="voice-progress-details">
                {transcript && (
                    <div className="voice-progress-card">
                        <strong>{listening ? "지금 하시는 말씀" : "인식한 문장"}</strong>
                        <p>“{transcript}”</p>
                    </div>
                )}
                {draft && <p className="voice-progress-draft"><strong>음성 주문 내역</strong> {draft}</p>}
            </div>
        </aside>
    )
}
