import { contributionDue, type ContributionStatus } from "./contribution-utils";

export function coupleHeroPartner(status: ContributionStatus, partner: "anas" | "salma") {
  const target = status.agreement?.targets[partner];
  const contributed = partner === "anas" ? status.anasActual : status.salmaActual;
  const repayment = Math.max(0, partner === "anas" ? status.anasPersonalDebt : status.salmaPersonalDebt);
  const due = status.agreement && target != null
    ? Math.max(0, Math.round((target - contributed) * 100) / 100)
    : Math.max(0, Math.round((contributionDue(status, partner) - repayment) * 100) / 100);
  const progress = target != null && target > 0
    ? Math.min(1, Math.max(0, contributed / target)) : null;
  return { due, repayment, progress, confirmed: !!status.agreement };
}

export type CouplePlanOverview = {
  jointPlan: number;
  partners: Record<"anas" | "salma", ReturnType<typeof coupleHeroPartner>>;
};

export function couplePlanOverview(status: ContributionStatus): CouplePlanOverview {
  return {
    jointPlan: status.jointPlan,
    partners: { anas: coupleHeroPartner(status, "anas"), salma: coupleHeroPartner(status, "salma") },
  };
}
