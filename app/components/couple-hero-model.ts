import { contributionLeft } from "../../lib/contribution-agreements";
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
  // Use the same outstanding advance as Contributions; already repaid amounts are not extra.
  const agreementMonth = status.agreement && status.advances?.months.find(month => month.month === status.agreement?.month);
  const extra = agreementMonth && due === 0 ? Math.max(0, -contributionLeft(agreementMonth, partner)) : 0;
  return { due, repayment, progress, extra, confirmed: !!status.agreement };
}

export type CouplePlanOverview = {
  jointPlan: number;
  partners: Record<"anas" | "salma", Omit<ReturnType<typeof coupleHeroPartner>, "extra"> & { extra?: number }>;
};

export function couplePlanOverview(status: ContributionStatus, includeLiveExtra = false): CouplePlanOverview {
  const partnerOverview = (partner: "anas" | "salma") => {
    const { extra, ...snapshot } = coupleHeroPartner(status, partner);
    return includeLiveExtra ? { ...snapshot, extra } : snapshot;
  };
  return {
    jointPlan: status.jointPlan,
    partners: { anas: partnerOverview("anas"), salma: partnerOverview("salma") },
  };
}
