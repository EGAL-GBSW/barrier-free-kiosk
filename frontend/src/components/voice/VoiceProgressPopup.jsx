import { useLayoutEffect, useRef } from "react"
import "./VoiceProgressPopup.css"

import { useI18n } from "../../i18n/context"

export default function VoiceProgressPopup({ phase, transcript, message, draft, onRetry, onClose }) {
    const { t, lang } = useI18n()
    const listening = phase === "listening"
    const bodyRef = useRef(null)
    const cardRef = useRef(null)

    useLayoutEffect(() => {
        const body = bodyRef.current
        const card = cardRef.current
        if (!body) return
        body.scrollTop = listening && card
            ? Math.max(0, card.offsetTop + card.offsetHeight - body.clientHeight)
            : 0
    }, [listening, phase, transcript, message, draft])

    if (phase === "idle") return null
    return (
        <aside className="voice-progress-popup" aria-label={t("voice.popupAria")} data-phase={phase}>
            <header className="voice-progress-header">
                <strong className="voice-progress-guide">{t("voice.guide")}</strong>
                <button type="button" className="voice-progress-close" onClick={onClose}>{t("common.close")}</button>
            </header>
            <div className="voice-progress-body" ref={bodyRef}>
                <h2 role="status" className={listening ? "voice-progress-mic" : undefined}>
                    {listening && <span aria-hidden="true" />}{t(`voice.phase.${phase}`)}
                </h2>
                <div className="voice-progress-main">
                    <div role="status" aria-live="polite" aria-atomic="true">
                        {lang !== "ko" && <p className="voice-progress-note">{t("voice.koreanOnly")}</p>}
                        {message && <p className="voice-caption">{message}</p>}
                    </div>
                    {phase === "retry" && (
                        <button type="button" className="voice-retry" onClick={onRetry}>
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                                strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                                <rect x="9" y="2" width="6" height="12" rx="3" />
                                <path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6" />
                            </svg>
                            {t("voice.retry")}
                        </button>
                    )}
                </div>
                <div className="voice-progress-details">
                    {transcript && (
                        <div className="voice-progress-card" ref={cardRef}>
                            <strong>{t(listening ? "voice.live" : "voice.transcript")}</strong>
                            <p>“{transcript}”</p>
                        </div>
                    )}
                    {draft && <p className="voice-progress-draft"><strong>{t("voice.draft")}</strong> {draft}</p>}
                </div>
            </div>
        </aside>
    )
}
