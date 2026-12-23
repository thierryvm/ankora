interface PasswordConfirmFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
}

/** Current password, asked again before a sensitive change to the account. */
export function PasswordConfirmField({ id, value, onChange }: PasswordConfirmFieldProps) {
  return (
    <div className="w-full space-y-1">
      <label htmlFor={id} className="block text-[12px] font-semibold text-[var(--text-secondary)]">
        Mot de passe actuel
      </label>
      <input
        id={id}
        type="password"
        autoComplete="current-password"
        maxLength={200}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="apple-input w-full px-3.5 py-2.5 text-[16px] sm:text-[14px]"
      />
    </div>
  );
}
