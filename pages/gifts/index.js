import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { getServerSession } from "next-auth/next"
import { authOptions } from "../api/auth/[...nextauth]"
import { validGiftQr } from "../../lib/giftQr"

export default function CommunityGift({ qrToken, invalidQr }) {
  const [gift, setGift] = useState(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(!invalidQr)

  const loadCurrentCode = useCallback(async () => {
    setBusy(true)
    setError("")
    try {
      // Scanning the on-site QR is the claim action. The API atomically enforces
      // the rolling cooldown, so repeated visits cannot allocate extra codes.
      const response = await fetch("/api/gifts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qr: qrToken }),
        cache: "no-store",
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "Unable to retrieve today's code")
      setGift(data)
    } catch (e) {
      setError(e.message || "Unable to retrieve today's code")
    } finally {
      setBusy(false)
    }
  }, [qrToken])

  useEffect(() => {
    if (invalidQr) return
    void loadCurrentCode()
    // Deliberately run on a new QR token, not on state changes.
  }, [invalidQr, loadCurrentCode])

  return <main className="gift-claim-page">
    <section className="gift-claim-card">
      <h1>LeighPogo Community Gift</h1>
      <p className="gift-muted">Your current event redemption code. One claim per account every 24 hours.</p>

      {invalidQr && <p role="alert" className="gift-warning">This event QR has expired. Please scan the current QR at the event.</p>}
      {error && <div role="alert" className="gift-warning">
        <p>{error}</p>
        <button type="button" disabled={busy} onClick={loadCurrentCode}>Try again</button>
      </div>}
      {busy && !error && <p className="gift-muted">Retrieving today&apos;s code…</p>}

      {gift && !busy && <>
        {gift.claim ? <div className="gift-current">
          <p className="gift-label">Today&apos;s redemption code</p>
          <strong className="gift-code">{gift.claim.code}</strong>
          <p className="gift-muted">{gift.claim.batchTitle}</p>
          <div className="gift-actions">
            <a className="gift-webstore-button" href={gift.claim.redeemUrl} target="_blank" rel="noopener noreferrer">
              Redeem in Pokémon GO Web Store ↗
            </a>
            <button type="button" className="gift-secondary" onClick={() => navigator.clipboard?.writeText(gift.claim.code)}>
              Copy code
            </button>
          </div>
          <p className="gift-muted">If the Web Store does not fill the code automatically, paste the code above into its redemption form.</p>
        </div> : (
          <div className="gift-current">
            {gift.nextClaimAt ? <>
              <p>No new code is available for this account yet.</p>
              <p className="gift-muted">Your next claim is available from <strong>{new Date(gift.nextClaimAt).toLocaleString("en-GB")}</strong>.</p>
            </> : gift.remaining === 0 ? (
              <p>No unclaimed, unexpired gift codes are currently available.</p>
            ) : (
              <p>No code was issued. Please ask an event organiser for assistance.</p>
            )}
          </div>
        )}
      </>}

      <p className="gift-home"><Link href="/">Back to LeighPogo</Link></p>
    </section>
    <style jsx>{`
      .gift-claim-page { max-width: 560px; margin: 30px auto; padding: 0 16px; }
      .gift-claim-card { background: #161b22; border: 1px solid #30363d; border-radius: 12px; padding: 22px; }
      h1 { font-size: 1.65rem; margin-bottom: 12px; }
      .gift-muted { color: #c9d1d9; line-height: 1.5; margin-top: 10px; }
      .gift-current { margin-top: 20px; padding: 18px; background: #0d1117; border: 1px solid #30363d; border-radius: 10px; }
      .gift-label { font-weight: 700; color: #7ee787; margin-bottom: 12px; }
      .gift-code { display: block; font-size: clamp(1.35rem, 5vw, 1.9rem); letter-spacing: .04em; color: #fff; overflow-wrap: anywhere; }
      .gift-actions { display: grid; gap: 10px; margin-top: 20px; }
      .gift-webstore-button { display: flex; align-items: center; justify-content: center; min-height: 46px; padding: 12px 16px; background: #238636; border: 1px solid #2ea043; border-radius: 8px; color: #fff; text-decoration: none; font-weight: 700; text-align: center; }
      .gift-webstore-button:hover, .gift-webstore-button:focus-visible { background: #2ea043; color: #fff; }
      .gift-secondary { background: #30363d; border: 1px solid #484f58; }
      .gift-secondary:hover { background: #484f58; }
      .gift-warning { background: #281d1d; border: 1px solid #a54343; border-radius: 8px; margin-top: 16px; padding: 14px; line-height: 1.5; }
      .gift-warning button { margin-top: 10px; }
      .gift-home { margin-top: 22px; }
      .gift-home a { color: #9ecbff; }
    `}</style>
  </main>
}

export async function getServerSideProps(context) {
  context.res.setHeader("Cache-Control", "private, no-store")
  const qrToken = typeof context.query.qr === "string" ? context.query.qr : ""
  // Expired and legacy QR links cannot initiate claims, even after signing in.
  if (!validGiftQr(qrToken)) return { props: { qrToken: "", invalidQr: true } }
  const next = "/gifts?qr=" + encodeURIComponent(qrToken)
  const session = await getServerSession(context.req, context.res, authOptions)
  if (!session?.user?.id) return { redirect: { destination: "/login?next=" + encodeURIComponent(next), permanent: false } }
  if (!session.user.privacyPolicyAccepted) return { redirect: { destination: "/privacy/accept?callbackUrl=" + encodeURIComponent(next), permanent: false } }
  return { props: { qrToken, invalidQr: false } }
}
