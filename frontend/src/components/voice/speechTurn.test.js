import { test } from "node:test"
import assert from "node:assert/strict"
import { createSpeechTurn } from "./speechTurn.js"

function setup(t) {
    t.mock.timers.enable({ apis: ["setTimeout"] })
    const mics = []
    const sent = []
    const retries = []
    class Recognition {
        start() { mics.push(this); this.onstart() }
        abort() { this.stopped = true }
        result(parts, final = true) {
            this.onresult({ results: parts.map(transcript => Object.assign([{ transcript }], { isFinal: final })) })
        }
    }
    const turn = createSpeechTurn(Recognition, {
        onStart() {}, onTranscript() {},
        onText: text => sent.push(text),
        onRetry: message => retries.push(message),
    })
    turn.start()
    return { turn, mics, sent, retries, tick: ms => t.mock.timers.tick(ms) }
}

test("처음 15초 동안 브라우저가 먼저 종료되어도 자동으로 다시 듣는다", t => {
    const { mics, retries, sent, tick } = setup(t)
    tick(6000)
    mics[0].onerror({ error: "no-speech" })
    tick(6000)
    mics[1].onend()
    tick(2999)
    assert.equal(mics.length, 3)
    assert.equal(retries.length, 0)
    tick(1)
    assert.equal(retries.length, 1)
    assert.equal(mics[2].stopped, true)
    assert.deepEqual(sent, [])
})

test("2.9초 뒤에 말을 이으면 마지막 확정 시점부터 다시 3초를 기다린다", t => {
    const { mics: [mic], sent, tick } = setup(t)
    tick(14500)
    mic.result(["아이스 라떼"])
    tick(2900)
    mic.onspeechstart()
    tick(600)
    mic.result(["아이스 라떼", "두"], false)
    tick(1500)
    assert.deepEqual(sent, [])
    mic.result(["아이스 라떼", "두 잔"])
    tick(2999)
    assert.deepEqual(sent, [])
    tick(1)
    assert.deepEqual(sent, ["아이스 라떼 두 잔"])
    assert.equal(mic.stopped, true)
})

test("인식이 재시작되어도 앞 문장을 보존하고 한 번만 전송한다", t => {
    const { mics, sent, tick } = setup(t)
    mics[0].result(["따뜻한"])
    mics[0].onend()
    tick(2900)
    mics[1].result(["아메리카노"])
    tick(3000)
    tick(15000)
    assert.deepEqual(sent, ["따뜻한 아메리카노"])
})

test("음성 주문을 닫으면 인식 재시작과 예약된 전송을 모두 취소한다", t => {
    const { turn, mics, sent, retries, tick } = setup(t)
    mics[0].result(["결제해 줘"])
    mics[0].onend()
    turn.stop()
    tick(30000)
    assert.equal(mics.length, 1)
    assert.deepEqual(sent, [])
    assert.deepEqual(retries, [])
})

test("권한 거절은 침묵으로 처리하지 않는다", t => {
    const { mics, retries, tick } = setup(t)
    mics[0].onerror({ error: "not-allowed" })
    assert.match(retries[0], /권한/)
    tick(15000)
    assert.equal(retries.length, 1)
    assert.equal(mics.length, 1)
})
