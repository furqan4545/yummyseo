import { useId, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { revalidateLogic } from "@tanstack/react-form";
import { toast } from "sonner";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { useAppForm } from "@/client/components/form/useAppForm";
import { Btn, ConfirmAction, fmtMoney } from "@/client/components/optic";
import {
  GhostRows,
  LoadError,
  Note,
  Row,
  Section,
} from "@/client/features/settings/optic/layout";
import { dataforseoAccessQueryOptions } from "@/client/features/seo-data/dataforseoAccessQuery";
import { guideLink } from "@/client/features/help/guides/guideLinks";
import { getFieldError } from "@/client/lib/forms";
import { isHostedClientAuthMode } from "@/lib/auth-mode";
import {
  getDataforseoBalance,
  removeDataforseoKey,
  saveDataforseoKey,
} from "@/serverFunctions/dataforseoKey";
import { BILLING_ROUTE } from "@/shared/billing";
import { saveDataforseoKeySchema } from "@/types/schemas/dataforseoKey";

const DATAFORSEO_API_ACCESS_URL = "https://app.dataforseo.com/api-access";

type Access = Awaited<
  ReturnType<
    NonNullable<ReturnType<typeof dataforseoAccessQueryOptions>["queryFn"]>
  >
>;

/**
 * Settings, SEO data: where the workspace's keyword, SERP, backlink and AI
 * answer data comes from, and the owner's form to bring their own DataForSEO
 * key.
 */
export function SeoDataSettings() {
  const access = useQuery(dataforseoAccessQueryOptions());
  return (
    <>
      <Section
        title="DataForSEO"
        description="Keyword research, SERPs, domain overview, backlinks, rank checks and AI visibility get their data from DataForSEO. Everything else works without it."
      >
        {access.isPending ? (
          <GhostRows rows={2} label="Loading SEO data settings" />
        ) : access.isError ? (
          <LoadError
            error={access.error}
            fallback="Couldn't load the SEO data settings."
            onRetry={() => void access.refetch()}
            retrying={access.isFetching}
          />
        ) : (
          <SourceRows access={access.data} />
        )}
      </Section>
      {access.data ? <KeySection access={access.data} /> : null}
    </>
  );
}

function SourceRows({ access }: { access: Access }) {
  if (access.source === "workspace" && access.key) {
    return (
      <>
        <Row
          label="Source"
          description="DataForSEO bills these calls to your account. YummySEO charges no credits for them."
        >
          <span className="o-ws-status" data-tone="ok">
            Your DataForSEO account
          </span>
        </Row>
        <Row label="API login">
          <span className="o-ws-faint">{access.key.login}</span>
        </Row>
        <BalanceRow />
      </>
    );
  }
  if (access.source === "platform") {
    return (
      <Row
        label="Source"
        description={
          access.metered ? (
            <>
              Calls use your plan&apos;s credits.{" "}
              {access.canManage && isHostedClientAuthMode() ? (
                <Link to={BILLING_ROUTE} className="o-ws-link">
                  Billing
                </Link>
              ) : null}
            </>
          ) : access.ownKeysAllowed ? (
            "Set up by whoever runs this server. Add your own key below to use your own DataForSEO account instead."
          ) : (
            "Every App holds the DataForSEO key. An owner or admin changes it with pnpm everyapp secret set DATAFORSEO_API_KEY."
          )
        }
      >
        <span className="o-ws-status" data-tone="ok">
          {access.metered ? "YummySEO plan" : "This server's key"}
        </span>
      </Row>
    );
  }
  return (
    <Row
      label="Source"
      description="The pages that need DataForSEO stay locked until a key is added. Free features aren't affected."
    >
      <span className="o-ws-status" data-tone="warn">
        Not set up
      </span>
    </Row>
  );
}

function BalanceRow() {
  const balance = useQuery({
    queryKey: ["dataforseo-balance"],
    queryFn: () => getDataforseoBalance(),
    staleTime: 60_000,
  });
  return (
    <Row label="Balance" description="Read from DataForSEO just now.">
      {balance.isPending ? (
        <span className="o-ghost" style={{ width: 56, height: 10 }} />
      ) : (
        <span className="o-ws-faint o-tnum">
          {balance.isError || balance.data?.balanceUsd == null
            ? "Couldn't read it"
            : fmtMoney(balance.data.balanceUsd)}
        </span>
      )}
    </Row>
  );
}

function KeySection({ access }: { access: Access }) {
  if (!access.ownKeysAllowed) return null;
  const replacing = access.key !== null;
  const title = replacing ? "Replace your key" : "Use your own DataForSEO key";
  if (!access.canManage) {
    return (
      <Section title={title}>
        <Note tone="info">
          Only the workspace owner can change the DataForSEO key.
        </Note>
      </Section>
    );
  }
  if (!access.canStoreKeys) {
    return (
      <Section title={title}>
        <Note tone="warn">
          This server can&apos;t store keys yet. Whoever runs it needs to set{" "}
          <code>DATAFORSEO_KEYS_SECRET</code> to at least 32 random characters
          (for example the output of <code>openssl rand -hex 32</code>) and
          restart it.
        </Note>
      </Section>
    );
  }
  return <KeyForm title={title} replacing={replacing} />;
}

function KeyForm({ title, replacing }: { title: string; replacing: boolean }) {
  const queryClient = useQueryClient();
  const loginId = useId();
  const passwordId = useId();
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  // A new source changes what every data page shows, so refetch them all.
  const refreshAll = () => queryClient.invalidateQueries();

  const save = useMutation({
    mutationFn: (data: { login: string; password: string }) =>
      saveDataforseoKey({ data }),
  });
  const remove = useMutation({
    mutationFn: () => removeDataforseoKey(),
    onSuccess: async () => {
      setConfirmingRemove(false);
      await refreshAll();
      toast.success("DataForSEO key removed");
    },
  });

  const form = useAppForm({
    defaultValues: { login: "", password: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: saveDataforseoKeySchema },
    onSubmit: async ({ value, formApi }) => {
      const result = await save.mutateAsync(value);
      if (!result.ok) {
        formApi.setErrorMap({
          onSubmit: {
            fields:
              result.problem === "rejected"
                ? {
                    password:
                      "DataForSEO didn't accept this login and password. Copy both from the API Access page: the API password isn't the one you sign in with.",
                  }
                : {
                    login:
                      "Couldn't reach DataForSEO to check this key. Try again in a moment.",
                  },
          },
        });
        return;
      }
      formApi.reset();
      await refreshAll();
      toast.success("DataForSEO key saved", {
        description: `SEO data now comes from ${value.login}.`,
      });
    },
  });

  return (
    <form.AppForm>
      <form.Form>
        <Section
          title={title}
          description={
            <>
              Find your API login and API password on DataForSEO&apos;s{" "}
              <a
                className="o-ws-link"
                href={DATAFORSEO_API_ACCESS_URL}
                target="_blank"
                rel="noreferrer"
              >
                API Access page
                <ArrowSquareOutIcon aria-hidden className="ml-0.5 inline" />
              </a>
              . New to DataForSEO? The{" "}
              <Link className="o-ws-link" {...guideLink("dataforseo-api-key")}>
                setup guide
              </Link>{" "}
              walks you through it. YummySEO checks the key with DataForSEO
              before saving it, and stores it encrypted.
            </>
          }
          footer={
            <>
              {replacing ? (
                <Btn variant="danger" onClick={() => setConfirmingRemove(true)}>
                  Remove key
                </Btn>
              ) : null}
              <form.Subscribe selector={(state) => state.isSubmitting}>
                {(isSubmitting) => (
                  <Btn type="submit" variant="primary" pending={isSubmitting}>
                    {replacing ? "Replace key" : "Save key"}
                  </Btn>
                )}
              </form.Subscribe>
            </>
          }
        >
          <form.Field name="login">
            {(field) => {
              const error = getFieldError(field.state.meta.errors);
              return (
                <Row
                  field
                  label="API login"
                  htmlFor={loginId}
                  error={error}
                  hintId={`${loginId}-hint`}
                >
                  <input
                    id={loginId}
                    className="o-input"
                    name={field.name}
                    type="text"
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                    onBlur={field.handleBlur}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `${loginId}-hint` : undefined}
                  />
                </Row>
              );
            }}
          </form.Field>
          <form.Field name="password">
            {(field) => {
              const error = getFieldError(field.state.meta.errors);
              return (
                <Row
                  field
                  label="API password"
                  htmlFor={passwordId}
                  error={error}
                  hintId={`${passwordId}-hint`}
                >
                  <input
                    id={passwordId}
                    className="o-input"
                    name={field.name}
                    type="password"
                    autoComplete="new-password"
                    spellCheck={false}
                    data-ph-mask
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                    onBlur={field.handleBlur}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `${passwordId}-hint` : undefined}
                  />
                </Row>
              );
            }}
          </form.Field>
        </Section>
      </form.Form>
      {confirmingRemove ? (
        <ConfirmAction
          title="Remove the DataForSEO key?"
          confirmLabel="Remove key"
          pending={remove.isPending}
          onClose={() => setConfirmingRemove(false)}
          onConfirm={() => remove.mutate()}
        >
          SEO data in this workspace goes back to this server&apos;s own key, or
          locks if it has none. Rank checks and AI visibility runs still in
          progress on your key stop collecting results.
        </ConfirmAction>
      ) : null}
    </form.AppForm>
  );
}
