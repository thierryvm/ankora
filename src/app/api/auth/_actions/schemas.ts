import { z } from "zod";

const StrongPasswordSchema = z
  .string()
  .min(8, "8 caractères minimum")
  .regex(/[A-Z]/, "Ajoute au moins une lettre majuscule")
  .regex(/[0-9]/, "Ajoute au moins un chiffre");

export const RegisterSchema = z.object({
  action: z.literal("register"),
  email: z.string().email("Adresse e-mail invalide"),
  display_name: z.string().min(1).max(60),
  password: StrongPasswordSchema,
});

export const LoginSchema = z.object({
  action: z.literal("login"),
  email: z.string().email(),
  password: z.string().min(1),
});

export const Verify2faSchema = z.object({
  action: z.literal("verify_2fa"),
  challengeToken: z.string().min(10),
  code: z.string().min(6, "Saisis ton code à 6 chiffres ou code de secours").max(32),
});

export const LogoutSchema = z.object({
  action: z.literal("logout"),
});

export const DeleteAccountSchema = z.object({
  action: z.literal("delete_account"),
  confirm_text: z.string().trim().refine((v) => v.toUpperCase() === "SUPPRIMER", {
    message: "Tape SUPPRIMER pour confirmer l'effacement définitif.",
  }),
  current_password: z.string().max(200).optional(),
});

const SAFE_AVATAR_DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export const UpdateProfileSchema = z.object({
  action: z.literal("update_profile"),
  display_name: z.string().min(1).max(60).optional(),
  email: z.string().email().optional(),
  current_password: z.string().max(200).optional(),
  avatar_url: z
    .string()
    .max(260_000, "Image trop volumineuse après compression.")
    .refine(
      (v) => v === "" || SAFE_AVATAR_DATA_URL_RE.test(v),
      "Format d'image non pris en charge (utilise JPEG, PNG, WebP ou HEIC)."
    )
    .nullable()
    .optional(),
  enabled_modules: z
    .object({
      taxes: z.boolean(),
      commitments: z.boolean(),
      lissage: z.boolean(),
      csvImport: z.boolean(),
    })
    .optional(),
});

export const ChangePasswordSchema = z.object({
  action: z.literal("change_password"),
  current_password: z.string().min(1),
  new_password: StrongPasswordSchema,
});
