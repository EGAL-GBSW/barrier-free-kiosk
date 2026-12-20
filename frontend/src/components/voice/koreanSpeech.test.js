import { test } from "node:test"
import assert from "node:assert/strict"
import { makeKoreanUtterance, spokenKorean, speakWithCaptions, voiceReply } from "./koreanSpeech.js"

class Utterance {
    constructor(text) { this.text = text }
}

test("available Korean natural voice is selected for the question", () => {
    const korean = { lang: "ko-KR", name: "Korean Natural" }
    const speech = makeKoreanUtterance("어떤 메뉴로 드릴까요?", {
        getVoices: () => [{ lang: "en-US", name: "English" }, korean],
    }, Utterance)
    assert.equal(speech.voice, korean)
    assert.equal(speech.lang, "ko-KR")
    assert.equal(speech.rate, 0.9)
    assert.equal(speech.text, "어떤 메뉴로 드릴까요?")
})

test("missing synthesis is reported and browser can use its default voice", () => {
    assert.equal(makeKoreanUtterance("안내", null, Utterance), null)
    assert.equal(makeKoreanUtterance("안내", { getVoices: () => [] }, Utterance).voice, null)
})

test("금액과 수량을 한국어로 읽는다", () => {
    assert.equal(spokenKorean("아이스 라떼 1잔, 샷 2개 추가. 총 6,500원입니다."),
        "아이스 라떼 한 잔, 샷 두 개 추가. 총 육천오백 원입니다.")
    assert.equal(spokenKorean("20잔 100,000원, 21개 11,100원"), "스무 잔 십만 원, 스물한 개 만천백 원")
})

test("기본 캐릭터 음성보다 한국어 전용 음색을 우선한다", () => {
    const voices = ["Eddy", "Yuna", "Google 한국의"].map(name => ({ lang: "ko-KR", name }))
    assert.equal(makeKoreanUtterance("안내", { getVoices: () => voices }, Utterance).voice, voices[2])
})

test("브라우저 음성도 각 문장의 재생 시작에 자막을 표시하고 마지막 종료 후에만 완료된다", async (t) => {
    const queue = []
    const shown = []
    const original = globalThis.window
    t.after(() => { globalThis.window = original })
    globalThis.window = {
        SpeechSynthesisUtterance: Utterance,
        speechSynthesis: { speak: (utterance) => queue.push(utterance) },
    }
    const finished = speakWithCaptions({
        message: "반영했어요. 더 필요한 게 있으세요?",
        signal: new AbortController().signal,
        onCaption: line => shown.push(line),
    }).then(() => shown.push("종료"))
    await new Promise(resolve => setTimeout(resolve, 0))
    assert.deepEqual(shown, [])
    queue[0].onstart()
    assert.deepEqual(shown, ["반영했어요."])
    queue[0].onend()
    await new Promise(resolve => setTimeout(resolve, 0))
    assert.deepEqual(shown, ["반영했어요."])
    queue[1].onstart()
    assert.deepEqual(shown, ["반영했어요.", "더 필요한 게 있으세요?"])
    queue[1].onend()
    await finished
    assert.equal(shown.at(-1), "종료")
})

test("안내 도중 화면을 닫으면 남은 자막과 다음 문장을 재생하지 않는다", async (t) => {
    const queue = []
    const shown = []
    const controller = new AbortController()
    const original = globalThis.window
    t.after(() => { globalThis.window = original })
    globalThis.window = {
        SpeechSynthesisUtterance: Utterance,
        speechSynthesis: { speak: u => queue.push(u), cancel: () => {} },
    }
    const playback = speakWithCaptions({
        message: "첫 안내입니다. 다음 안내입니다.", signal: controller.signal,
        onCaption: line => shown.push(line),
    })
    await new Promise(resolve => setTimeout(resolve, 0))
    controller.abort()
    queue[0].onstart()
    await assert.rejects(playback, { name: "AbortError" })
    assert.deepEqual(shown, [])
    assert.equal(queue.length, 1)
})

test("짧은 안내는 단일 메뉴의 표준 질문과 일반 주문 반영에만 적용한다", () => {
    const message = "딥 초코 프라페는 보통과 큰 사이즈 중 어떤 걸로 드릴까요?"
    const result = { message, pending: { question: message }, cart: [{}] }
    assert.equal(voiceReply(result, false), "보통과 큰 사이즈 중 골라 주세요.")
    assert.equal(voiceReply({ ...result, cart: [{}, {}] }, false), message)
    assert.equal(voiceReply({ ...result, message: "선택할 수 없어요." }, false), "선택할 수 없어요.")
    assert.equal(voiceReply({ message: "주문을 반영했어요." }, true), "더 담거나 결제해 주세요.")
})
