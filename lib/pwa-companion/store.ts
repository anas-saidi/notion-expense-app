import { createHash, randomBytes, randomUUID } from "node:crypto";
import { financeDatabasePool, type SqlDriver } from "@/lib/mirror/store";
import { isAllowedNotionIdentity } from "@/lib/auth";
import type { Subscription } from "./server";

const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const secret = () => randomBytes(32).toString("base64url");
export const isSecret = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
export const isLinkId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
export type Owner = { id: string; email: string | null };
type Device = { endpoint_hash: string; user_id: string; email: string | null; subscription: Subscription };
export function companionStore(household: string) {
  const pool = financeDatabasePool();
  if (!pool) throw new Error("Companion storage unavailable");
  return new CompanionStore(pool, household);
}
export class CompanionStore {
  constructor(private db: SqlDriver, private household: string) {}

  async createLink(owner: Owner) {
    const id = randomUUID(), proof = secret();
    // Expired intents need no retention. Pin creation to a one-statement request;
    // the short-lived proof only ever leaves as a JSON response to Scriptable.
    await this.db.query(`INSERT INTO public.finance_device_links (id,household,proof_hash,initiated_by,expires_at)
      VALUES ($1,$2,$3,$4,now()+interval '5 minutes')`, [id, this.household, hash(proof), owner.id]);
    return { id, proof };
  }

  async bind(id: string, invitation: string) {
    const proof = secret();
    const result = await this.db.query(`UPDATE public.finance_device_links SET proof_hash=$4,bound_at=now()
      WHERE id=$1 AND household=$2 AND proof_hash=$3 AND expires_at>now() AND bound_at IS NULL RETURNING id`,
    [id, this.household, hash(invitation), hash(proof)]);
    return result.rowCount ? proof : null;
  }

  async approve(id: string, owner: Owner) {
    const result = await this.db.query(`UPDATE public.finance_device_links SET approved_user=$3,approved_email=$4
      WHERE id=$1 AND household=$2 AND expires_at>now() AND bound_at IS NOT NULL AND initiated_by=$3 AND approved_user IS NULL RETURNING id`,
    [id, this.household, owner.id, owner.email]);
    return !!result.rowCount;
  }

  async redeem(id: string, proof: string) {
    const token = secret();
    // The consume and grant insert are atomic, even across concurrent workers.
    const result = await this.db.query(`WITH consumed AS (
      UPDATE public.finance_device_links SET redeemed_at=now()
      WHERE id=$1 AND household=$2 AND proof_hash=$3 AND expires_at>now()
        AND approved_user IS NOT NULL AND redeemed_at IS NULL
      RETURNING approved_user,approved_email
    )
    INSERT INTO public.finance_widget_grants (token_hash,household,user_id,email,expires_at)
    SELECT $4,$2,approved_user,approved_email,now()+interval '180 days' FROM consumed RETURNING token_hash`,
    [id, this.household, hash(proof), hash(token)]);
    return result.rowCount ? token : null;
  }

  async widgetOwner(token: string) {
    const { rows } = await this.db.query(`SELECT user_id AS id,email FROM public.finance_widget_grants
      WHERE token_hash=$1 AND household=$2 AND expires_at>now()`, [hash(token), this.household]);
    const owner = rows[0] as Owner | undefined;
    return owner && isAllowedNotionIdentity(owner) ? owner : null;
  }

  async revokeWidgets(owner: Owner) {
    // Remove intents first. If a redeem started first, the following statement sees
    // and removes its grant as well after the link deletion acquires the row lock.
    await this.db.query("DELETE FROM public.finance_device_links WHERE household=$1 AND initiated_by=$2", [this.household, owner.id]);
    await this.db.query("DELETE FROM public.finance_widget_grants WHERE household=$1 AND user_id=$2", [this.household, owner.id]);
  }

  async subscribe(owner: Owner, subscription: Subscription) {
    const result = await this.db.query(`INSERT INTO public.finance_push_devices
      (household,endpoint_hash,user_id,email,subscription) VALUES ($1,$2,$3,$4,$5)
      ON CONFLICT (household,endpoint_hash) DO UPDATE SET email=excluded.email, subscription=excluded.subscription
      WHERE finance_push_devices.user_id=excluded.user_id RETURNING endpoint_hash`,
    [this.household, hash(subscription.endpoint), owner.id, owner.email, subscription]);
    return !!result.rowCount;
  }

  async removeDevice(endpointHash: string, ownerId: string) {
    await this.db.query(`DELETE FROM public.finance_push_devices WHERE household=$1 AND endpoint_hash=$2 AND user_id=$3`,
    [this.household, endpointHash, ownerId]);
  }

  async unsubscribe(owner: Owner, endpoint: string) {
    await this.removeDevice(hash(endpoint), owner.id);
  }

  async devices() {
    const { rows } = await this.db.query(`SELECT endpoint_hash,user_id,email,subscription
      FROM public.finance_push_devices WHERE household=$1`, [this.household]);
    return (rows as Device[]).filter(row => isAllowedNotionIdentity({ id: row.user_id, email: row.email }));
  }

  async claim(endpointHash: string, ownerId: string, occurrence: string, kind: string) {
    // Reserve before sending. A crash or ambiguous provider failure never causes a duplicate.
    const result = await this.db.query(`INSERT INTO public.finance_push_sent(household,endpoint_hash,occurrence,due_kind)
      SELECT $1,$2,$4,$5 FROM public.finance_push_devices
      WHERE household=$1 AND endpoint_hash=$2 AND user_id=$3 ON CONFLICT DO NOTHING RETURNING occurrence`,
    [this.household, endpointHash, ownerId, occurrence, kind]);
    return !!result.rowCount;
  }

  async cleanup() {
    await this.db.query("DELETE FROM public.finance_device_links WHERE household=$1 AND expires_at <= now()", [this.household]);
    await this.db.query("DELETE FROM public.finance_widget_grants WHERE household=$1 AND expires_at <= now()", [this.household]);
    await this.db.query("DELETE FROM public.finance_push_sent WHERE household=$1 AND claimed_at < now()-interval '45 days'", [this.household]);
  }
}
