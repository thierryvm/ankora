import Link from "next/link";
import { PRIMARY_BUTTON } from "./styles";

interface SignUpButtonProps {
  isAuthenticated: boolean;
  onSignUp: () => void;
}

/** Main action of the page: sign up, or back to the app for someone already signed in. */
export function SignUpButton({ isAuthenticated, onSignUp }: SignUpButtonProps) {
  if (isAuthenticated) {
    return (
      <Link href="/" className={PRIMARY_BUTTON}>
        Retourner dans mon application
      </Link>
    );
  }
  return (
    <button type="button" onClick={onSignUp} className={PRIMARY_BUTTON}>
      Créer mon compte gratuit
    </button>
  );
}
