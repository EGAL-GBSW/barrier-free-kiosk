import { useLayoutEffect, useRef } from "react"
import "./VoicePage.css"
import ProductGrid from "../menu/ProductGrid"
import MenuPagination from "../menu/MenuPagination"
import VoiceProgressPopup from "../voice/VoiceProgressPopup"
import { useI18n } from "../../i18n/context"

/**
 * VoicePage
 * 메뉴 화면: 메뉴 카탈로그와 음성 인식 상태 안내 문구를 보여줍니다.
 * 터치/음성 주문 전환 버튼은 왼쪽 카테고리 탭(CategoryTabs)에 있습니다.
 *
 * Props:
 *   products         {Array}     현재 페이지 상품 목록
 *   pageSize         {number}    페이지당 상품 수
 *   currentPage      {number}    현재 페이지 (1-based)
 *   totalPages       {number}    전체 페이지 수
 *   onSelectProduct  {Function}  상품 선택 핸들러
 *   onPageChange     {Function}  페이지 변경 핸들러
 *   speechStatus     {string}    음성 상태 안내 문구
 *   notice           {string}    메뉴 그리드 위 안내 문구 (AI 추천 탭의 추천 조건·빈 상태 안내)
 */
function VoicePage({
    products = [],
    pageSize = 6,
    currentPage = 1,
    totalPages = 1,
    onSelectProduct,
    onPageChange,
    speechStatus = "",
    notice = "",
    draft = "",
    voiceProgress,
}) {
    const { t } = useI18n()
    const pageRef = useRef(null)
    const showRecommendations = Boolean(notice && products.length && voiceProgress && voiceProgress.phase !== "idle")

    const firstProductId = products[0]?.id
    useLayoutEffect(() => {
        if (!showRecommendations) return
        const page = pageRef.current
        const card = page.querySelector(".product-card")
        if (!card) return

        // 같은 그리드 행의 카드는 높이가 같으므로 첫 카드 아래부터 안내창을 배치한다.
        const update = () => {
            const bottom = Math.ceil(card.getBoundingClientRect().bottom)
            page.style.setProperty("--first-row-bottom", `${bottom}px`)
        }
        update()
        const observer = new ResizeObserver(update)
        observer.observe(card)
        observer.observe(page)
        observer.observe(page.querySelector(".menu-notice"))
        window.addEventListener("resize", update)
        document.addEventListener("scroll", update, true)
        return () => {
            observer.disconnect()
            window.removeEventListener("resize", update)
            document.removeEventListener("scroll", update, true)
            page.style.removeProperty("--first-row-bottom")
        }
    }, [showRecommendations, firstProductId, notice, pageSize])

    return (
        <section ref={pageRef} data-recommendations={showRecommendations || undefined} className="voice-page-v2" aria-label={t("voice.pageAria")}>
            {/* 메뉴 카탈로그 (터치 메뉴와 동일) */}
            <div className="voice-catalogue">
                {notice && (
                    <p className="menu-notice" role="status">
                        {notice}
                    </p>
                )}
                <MenuPagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    onPageChange={onPageChange}
                >
                    <ProductGrid
                        products={products}
                        pageSize={pageSize}
                        onSelectProduct={onSelectProduct}
                    />
                </MenuPagination>
            </div>

            {voiceProgress ? (
                <VoiceProgressPopup
                    {...voiceProgress}
                    message={speechStatus}
                    draft={draft}
                />
            ) : (
                <p className="voice-inline-status" role="status">
                    {speechStatus}
                </p>
            )}
        </section>
    )
}

export default VoicePage
