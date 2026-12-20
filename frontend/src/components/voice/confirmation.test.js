import { test } from "node:test"
import assert from "node:assert/strict"
import { isCheckoutRequest, readyItems } from "./confirmation.js"

test("옵션 선택을 마치면 한 번의 결제 요청으로 진행한다", () => {
    for (const text of [
        "결제해 줘", "결제해 주세요.", "계산할게요", "네, 결제를 해주세요", "결제하기",
        "네, 주문할게요.", "네 주문해 주세요", "주문해줘", "그걸로 할게", "그렇게 해",
        "응 그렇게 해 줘", "주문 확정해 주세요", "그대로 결제해 주세요", "이대로 진행해줘",
    ]) assert.equal(isCheckoutRequest(text), true, text)
})

test("단순 긍정, 부정, 보류, 변경, 취소, 추가와 질문은 바로 결제하지 않는다", () => {
    for (const text of [
        "", "네", "맞아요", "응", "좋아", "아니요", "잠깐만요", "네, 잠시만요", "그렇게 하지 마",
        "그걸로 할게요 아니 취소", "결제해줘 말고 그만해", "네 한 잔 더", "네 샷은 빼줘",
        "그렇게 해 주지 마", "네, 결제 취소", "그렇게 해도 돼요?", "그걸로 두 잔 주문해 줘",
        "주문해줘야 되나요", "네 잔으로 바꿔줘", "결제 금액이 얼마죠", "주문 안 할게요",
    ]) assert.equal(isCheckoutRequest(text), false, text)
})

test("미완성이나 취소 상태의 메뉴로 결제창을 열지 않는다", () => {
    const ready = { next_action: "continue", ready_for_quote: true, items: [{ menuId: 6 }] }
    assert.equal(readyItems(ready), ready.items)
    assert.equal(readyItems({ ...ready, next_action: "request_quote" }), ready.items)
    for (const override of [
        { next_action: "ask_clarification" }, { next_action: "cancel_checkout" },
        { needs_clarification: true }, { pending: { field: "size" } },
        { ready_for_quote: false }, { error: "invalid_order" }, { items: [] },
    ]) assert.equal(readyItems({ ...ready, ...override }), null)
})
