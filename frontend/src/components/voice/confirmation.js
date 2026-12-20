// AI가 모든 선택을 마친 주문을 반환했을 때만 쓴다. "네"만으로는 결제 단계로 넘어가지 않는다.
export function isCheckoutRequest(text) {
    const words = text.normalize("NFC")
        .replace(/[\s,.!。，！]/gu, "")
        .replace(/할께/g, "할게")
        .replace(/^(?:네네?|넵|예예?|응|그래요?|좋아(?:요)?|그럼)/, "")
    const action = /^(?:주문(?:을|확정)?|결[제재](?:를)?|계산(?:을)?)(?:하기|해|해줘요?|해주세요|해주십시오|할게요?|할래요?|하겠습니다|부탁해요|부탁드립니다)$/
    const rest = words.replace(/^(?:그걸로|그거로|그렇게|그대로|이걸로|이대로|이렇게|지금대로)/, "")
    if (action.test(rest)) return true
    return words !== rest && /^(?:진행)?(?:해|해줘요?|해주세요|할게요?|할래요?|하겠습니다)$/.test(rest)
}

export function readyItems(result) {
    if (!result.ready_for_quote || result.needs_clarification || result.pending || result.error ||
        !["continue", "request_quote"].includes(result.next_action) || !result.items?.length) return null
    return result.items
}
