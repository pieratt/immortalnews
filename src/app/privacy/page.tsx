export const metadata = {
  title: 'Privacy',
  description: 'Privacy policy',
}

export default function PrivacyPage() {
  return (
    <main
      style={{
        maxWidth: 640,
        margin: '0 auto',
        padding: '48px 20px',
        color: '#f2f2f2',
        background: '#0a0a0a',
        minHeight: '100vh',
        fontFamily: 'Georgia, "Times New Roman", serif',
        lineHeight: 1.55,
      }}
    >
      <h1 style={{ fontSize: 32, fontWeight: 500, marginBottom: 16 }}>Privacy</h1>
      <p style={{ opacity: 0.8 }}>
        We store account email, profile info you choose to publish, and content you create
        (posts, artifacts, reactions). Magic-link auth uses your email only to sign you in.
        We do not sell personal data.
      </p>
      <p style={{ opacity: 0.8 }}>
        Questions: contact the site operator via the email used for your account invite.
      </p>
      <p style={{ marginTop: 28 }}>
        <a href="/" style={{ color: '#fff' }}>
          ← back
        </a>
      </p>
    </main>
  )
}
