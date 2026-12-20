import { useMemo, useState } from "react"
import { I18nContext, createI18n } from "./i18n/context"
import "./App.css"
import AppLayout from "./components/layout/AppLayout"
import PaymentResultPage from "./components/pages/PaymentResultPage"
import { createPaymentOrder } from "./api/client"
import { total } from "./components/menu/menuData"

const widgetDemo = import.meta.env.VITE_CHECKOUT_MODE === "widget-demo"
const testMode = import.meta.env.VITE_CHECKOUT_MODE === "toss-test"

async function startTestPayment({ cart, orderType, widgets }) {
  const order = await createPaymentOrder(orderType, cart, total(cart))
  await widgets.requestPayment({
    orderId: order.orderId,
    orderName: order.orderName,
    successUrl: `${window.location.origin}/payment/success`,
    failUrl: `${window.location.origin}/payment/fail`,
  })
}

const isPaymentReturn = () =>
  /^\/payment\/(success|fail)\/?$/.test(window.location.pathname)

function App() {
  const [paymentReturn, setPaymentReturn] = useState(() => testMode && isPaymentReturn())
  const [page, setPage] = useState(paymentReturn ? "complete" : "start")
  const [step, setStep] = useState(paymentReturn ? 5 : 1)
  const [font, setFont] = useState(0)
  const [language, setLanguage] = useState("ko")

  const goToStart = () => {
    if (paymentReturn) {
      window.history.replaceState(null, "", "/")
      setPaymentReturn(false)
    }
    setPage("start")
    setStep(1)
  }

  const i18n = useMemo(() => createI18n(language), [language])

  return (
    <I18nContext.Provider value={i18n}>
    <AppLayout
      page={page}
      currentStep={step}
      font={font}
      onFont={setFont}
      widgetDemo={widgetDemo}
      language={language}
      onLanguage={setLanguage}
      onCheckout={testMode ? startTestPayment : undefined}
      completeSlot={
        paymentReturn ? <PaymentResultPage onDone={goToStart} /> : undefined
      }
      onHome={(action, mode) => {
        if (action === "DINE_IN" || action === "TAKEOUT") {
          setPage(mode === "voice" ? "voice" : "menu")
          setStep(2)
        } else if (action === "start") {
          goToStart()
        } else {
          setPage(page === "start" ? "menu" : "start")
          setStep(page === "start" ? 2 : 1)
        }
      }}
    />
    </I18nContext.Provider>
  )
}

export default App
