"use client";

import {
  Bot,
  Briefcase,
  Bug,
  Car,
  Coins,
  CreditCard,
  FileCheck,
  Fuel,
  Gift,
  GraduationCap,
  Heart,
  HeartPulse,
  HelpCircle,
  Home,
  Landmark,
  Laptop,
  Palette,
  PiggyBank,
  Plane,
  Shield,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Tag,
  Target,
  Users,
  Utensils,
} from "lucide-react";

/**
 * Icônes vectorielles professionnelles (Lucide) pour remplacer tous les emojis
 * sur les catégories de dépenses, projets d'épargne, types de retours et rentrées.
 */
export function CategoryIcon({
  category,
  className = "h-3.5 w-3.5",
}: {
  category: string;
  className?: string;
}) {
  const key = (category || "").toLowerCase();
  if (key.includes("course")) return <ShoppingCart className={className} />;
  if (key.includes("carburant") || key.includes("mobilit")) return <Fuel className={className} />;
  if (key.includes("resto") || key.includes("sortie")) return <Utensils className={className} />;
  if (key.includes("maison") || key.includes("shopping")) return <ShoppingBag className={className} />;
  if (key.includes("sant") || key.includes("mutuelle")) return <HeartPulse className={className} />;
  if (key.includes("logement") || key.includes("énergie") || key.includes("energie"))
    return <Home className={className} />;
  if (key.includes("ia")) return <Bot className={className} />;
  if (key.includes("télécom") || key.includes("telecom") || key.includes("abo"))
    return <Smartphone className={className} />;
  if (key.includes("impôt") || key.includes("impot") || key.includes("admin") || key.includes("spf"))
    return <Landmark className={className} />;
  if (key.includes("pension")) return <Heart className={className} />;
  if (key.includes("revenu") || key.includes("salaire") || key.includes("complément"))
    return <Coins className={className} />;
  if (key.includes("provision") || key.includes("épargne") || key.includes("epargne"))
    return <PiggyBank className={className} />;
  if (key.includes("allocation")) return <Users className={className} />;
  if (key.includes("assurance")) return <Shield className={className} />;
  if (key.includes("vie courante")) return <CreditCard className={className} />;
  return <Tag className={className} />;
}

export const GOAL_ICON_OPTIONS = [
  { id: "shield", label: "Sécurité" },
  { id: "plane", label: "Voyage" },
  { id: "car", label: "Mobilité" },
  { id: "home", label: "Maison" },
  { id: "graduation", label: "Études" },
  { id: "laptop", label: "Tech" },
  { id: "gift", label: "Cadeau" },
  { id: "target", label: "Objectif" },
] as const;

export function GoalIcon({
  icon,
  className = "h-4.5 w-4.5",
}: {
  icon?: string | null;
  className?: string;
}) {
  const val = (icon || "target").trim();
  switch (val) {
    case "shield":
    case "🛡️":
    case "🛡":
      return <Shield className={className} />;
    case "plane":
    case "✈️":
    case "✈":
      return <Plane className={className} />;
    case "car":
    case "🚗":
      return <Car className={className} />;
    case "home":
    case "🏠":
      return <Home className={className} />;
    case "graduation":
    case "🎓":
      return <GraduationCap className={className} />;
    case "laptop":
    case "💻":
      return <Laptop className={className} />;
    case "gift":
    case "🎁":
      return <Gift className={className} />;
    case "target":
    case "🎯":
    default:
      return <Target className={className} />;
  }
}

export function FeedbackKindIcon({
  kind,
  className = "h-3.5 w-3.5",
}: {
  kind: string;
  className?: string;
}) {
  if (kind === "bug") return <Bug className={className} />;
  if (kind === "coherence") return <Palette className={className} />;
  if (kind === "suggestion") return <Sparkles className={className} />;
  return <HelpCircle className={className} />;
}

export function IncomePresetIcon({
  kind,
  className = "h-3.5 w-3.5",
}: {
  kind: string;
  className?: string;
}) {
  if (kind === "salary") return <Briefcase className={className} />;
  if (kind === "health") return <HeartPulse className={className} />;
  if (kind === "insurance") return <Shield className={className} />;
  if (kind === "family") return <Users className={className} />;
  if (kind === "allowance") return <FileCheck className={className} />;
  if (kind === "pension") return <Landmark className={className} />;
  return <Sparkles className={className} />;
}
