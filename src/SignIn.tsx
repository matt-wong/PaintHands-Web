import { useEffect, useState } from "react";
import { auth } from "./api";
import App from "./App";

// Shows the app to someone who's signed in, or else a sign-in button
function SignIn() {
  const { data: session, isPending, error, refetch } = auth.useSession();
  // Google sends people back with ?error=... if it didn't work
  const [failed, setFailed] = useState(window.location.search.includes("error="));

  // The page can open before the server is ready, so keep trying
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(refetch, 1000);
    return () => clearTimeout(timer);
  }, [error, refetch]);

  async function signIn() {
    const { error } = await auth.signIn.social({ provider: "google", callbackURL: "/" });
    setFailed(error !== null);
  }

  if (session) return <App key={session.user.id} userName={session.user.name} />;
  return (
    <main className="container">
      <header className="topbar">
        <h1>PaintHands</h1>
      </header>
      <div className="sign-in">
        {isPending || error ? (
          "Connecting..."
        ) : (
          <button type="button" className="pixel-btn" onClick={signIn}>
            Sign in with Google
          </button>
        )}
        {failed && <p role="alert">Couldn't sign in. Is your account on the guest list?</p>}
      </div>
    </main>
  );
}

export default SignIn;
