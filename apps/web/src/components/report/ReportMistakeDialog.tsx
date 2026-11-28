"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogActions } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { Textarea } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { toast } from "@/components/ui/Toast";
import { ApiRequestError, api } from "@/lib/api";
import { apiErrorKey } from "@/lib/api-errors";

/** What a visitor can say is wrong on a title's page and on a person's. */
const TOPICS = {
  title: ["name", "overview", "images", "dates", "episodes", "people", "age", "watch", "other"],
  person: ["name", "photo", "biography", "dates", "credits", "other"],
} as const;
type Topic = (typeof TOPICS)["title"][number] | (typeof TOPICS)["person"][number];

/**
 * «Report a mistake»: where the mistake is (a list of the page's parts) and, if it helps, what is wrong — required for
 * "Something else". Sent, the dialog closes and a toast says so; the report goes to the admin's queue, who fixes the
 * data. `name` — the title's or the person's, under the heading.
 */
export function ReportMistakeDialog({
  open,
  onOpenChange,
  kind,
  code,
  name,
  series = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: "title" | "person";
  code: string;
  name: string;
  /** A series has seasons and episodes to be wrong about. */
  series?: boolean;
}) {
  const t = useTranslations("report");
  const tc = useTranslations("common");
  const tr = useTranslations();
  const [topic, setTopic] = useState<Topic | undefined>(undefined);
  const [text, setText] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ topic?: string; text?: string; form?: string }>({});
  const topics = TOPICS[kind].filter((x) => x !== "episodes" || series);
  const other = topic === "other";

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setTopic(undefined);
      setText("");
      setErrors({});
    }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = { ...(topic ? {} : { topic: t("errTopic") }), ...(other && text.trim().length < 3 ? { text: t("errText") } : {}) };
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await api("/api/catalog/report", { method: "POST", json: { kind, ref: code, topic, ...(text.trim() ? { text: text.trim() } : {}), ...(website ? { website } : {}) } });
      close(false);
      toast.success(t("sent"));
    } catch (err) {
      setErrors({ form: err instanceof ApiRequestError && err.code === "rate_limited" ? t("errTooMany") : tr(apiErrorKey(err)) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={close} title={t("title")} description={name} size="sm">
      <form className="space-y-4" onSubmit={(e) => void submit(e)} noValidate>
        <Field label={t("where")} error={errors.topic}>
          {(id, d, invalid) => (
            <Select<Topic>
              id={id}
              aria-describedby={d}
              invalid={invalid}
              value={topic}
              placeholder={t("wherePlaceholder")}
              options={topics.map((x) => ({ value: x, label: t(`topics.${kind}.${x}`) }))}
              onValueChange={(v) => {
                setTopic(v);
                setErrors((s) => ({ ...s, topic: undefined, text: undefined }));
              }}
              className="w-full"
            />
          )}
        </Field>
        <Field label={t("what")} hint={other ? undefined : t("optional")} error={errors.text}>
          {(id, d, invalid) => (
            <Textarea
              id={id}
              aria-describedby={d}
              invalid={invalid}
              rows={4}
              maxLength={1000}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setErrors((s) => ({ ...s, text: undefined }));
              }}
            />
          )}
        </Field>
        {/* People never see this field; a bot that fills it is told "sent" and nothing is kept. */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={website} onChange={(e) => setWebsite(e.target.value)} className="hidden" />
        {errors.form && <InlineAlert tone="danger">{errors.form}</InlineAlert>}
        <DialogActions className="mt-2">
          <Button variant="secondary" onClick={() => close(false)}>
            {tc("cancel")}
          </Button>
          <Button type="submit" loading={busy}>
            {t("send")}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
