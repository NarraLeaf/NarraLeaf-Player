import { useState } from "react";
import {
    KeyRound,
    Lock,
    MonitorCog,
    Play,
    Presentation,
    TimerReset,
    TriangleAlert,
    Volume2,
} from "lucide-react";
import {
    BOOTH_LIMITS,
    type BoothSettings,
    type BoothSnapshot,
    type LauncherSnapshot,
} from "@narraleaf/player-launcher-protocol";
import { getLauncher } from "../api";
import { t } from "../i18n";
import { Badge, Button, Input, Select, Switch, TEXT } from "../ui/controls";
import { cn } from "../ui/cn";
import { Modal } from "../ui/Modal";
import { Section, SettingRow } from "./settings-layout";

/**
 * The operator's page for a showcase session.
 *
 * Booth mode lives in the sidebar rather than in Settings because these values are used during an
 * event: the exit password, the idle reset and the sound policy are operated, not configured once.
 * The page is only routed on hosts whose snapshot reports `features.boothMode`.
 *
 * The top card answers the two questions staff have at the machine at a glance: is the booth
 * running, and what will happen to a visitor who walks away. The settings below it are locked for
 * the length of a session because the host rejects changes then anyway.
 */
export function BoothPage(props: {
    snapshot: LauncherSnapshot;
    booth: BoothSnapshot;
    onUpdate: (patch: Partial<BoothSettings>) => Promise<void>;
    onPin: (pin: string | null) => Promise<boolean>;
    notify: (kind: "info" | "success" | "error", message: string) => void;
}) {
    const { snapshot, booth } = props;
    const settings = booth.settings;
    const games = snapshot.games;
    const [pinDialog, setPinDialog] = useState(false);
    const [gameId, setGameId] = useState(() => games[0]?.gameId ?? "");
    const selectedGameId = games.some(game => game.gameId === gameId) ? gameId : games[0]?.gameId ?? "";
    const active = booth.active;
    const activeGame = games.find(game => game.gameId === booth.gameId) ?? null;
    const otherRunning = !active && snapshot.runningGameIds.length > 0;
    const locked = active;
    const chord = snapshot.platform === "macos" ? "Cmd+Shift+Option+Q" : "Ctrl+Shift+Alt+Q";
    const idleOptions = [...new Set([0, 30, 60, 180, 300, 600, 900, 1800, settings.idleTimeoutSeconds])]
        .sort((a, b) => a - b);
    const warningOptions = [...new Set([10, 20, 30, 60, settings.warningSeconds])]
        .sort((a, b) => a - b);
    const idleLabel = (seconds: number): string => {
        if (seconds === 0) {
            return t("settings.booth.idleOff");
        }
        return seconds < 60
            ? t("settings.booth.idleSeconds", { count: seconds })
            : t("settings.booth.idleMinutes", { count: Math.round(seconds / 60) });
    };
    const warningLabel = (seconds: number): string => t("settings.booth.warningSeconds", { count: seconds });

    const chips: string[] = [];
    if (settings.idleTimeoutSeconds <= 0) {
        chips.push(t("settings.booth.summaryNoReset"));
    } else {
        chips.push(t("settings.booth.summaryIdle", { timeout: idleLabel(settings.idleTimeoutSeconds) }));
        chips.push(t("settings.booth.summaryWarning", { warning: warningLabel(settings.warningSeconds) }));
    }
    if (settings.clearSaves) {
        chips.push(t("settings.booth.summaryClearSaves"));
    }
    if (settings.clearProgress) {
        chips.push(t("settings.booth.summaryClearProgress"));
    }
    if (settings.audio.alwaysMuted) {
        chips.push(t("settings.booth.alwaysMuted"));
    } else if (settings.audio.muteUntilInput) {
        chips.push(t("settings.booth.summaryMuted"));
    }

    const startBooth = async (): Promise<void> => {
        if (!selectedGameId) {
            return;
        }
        try {
            const result = await getLauncher().startBooth(selectedGameId);
            if (!result.ok) {
                props.notify("error", result.error.message);
            }
        } catch {
            props.notify("error", t("launcher.errors.launchFailed"));
        }
    };

    const toggle = (
        label: string,
        checked: boolean,
        apply: (next: boolean) => void,
        disabled = false,
    ) => (
        <Switch
            checked={checked}
            onChange={apply}
            disabled={locked || disabled}
            aria-label={label}
        />
    );

    return (
        <div className="h-full overflow-y-auto">
            <div className="mx-auto max-w-3xl px-6 pb-10 pt-4">
                <div className="mb-4 border-b border-edge px-2 pb-2">
                    <h1 className={cn("m-0", TEXT.title)}>{t("settings.booth.title")}</h1>
                    <p className="m-0 mt-1 text-xs text-fg-subtle">{t("settings.booth.subtitle")}</p>
                </div>

                <div
                    className={cn(
                        "relative overflow-hidden rounded-lg border px-5 py-4",
                        active ? "border-success/25 bg-success/[0.04]" : "border-edge bg-surface-raised",
                    )}
                >
                    <div
                        aria-hidden
                        className="pointer-events-none absolute -right-24 -top-28 h-64 w-64 rounded-full bg-primary/10 blur-3xl"
                    />
                    <div className="relative flex flex-wrap items-start gap-4">
                        <div
                            className={cn(
                                "grid h-11 w-11 shrink-0 place-items-center rounded-lg border",
                                active
                                    ? "border-success/30 bg-success/10 text-success"
                                    : "border-primary/25 bg-primary/10 text-primary",
                            )}
                        >
                            <Presentation className="h-5 w-5" />
                        </div>

                        <div className="min-w-0 flex-1 basis-60">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-base font-semibold text-fg">
                                    {active
                                        ? t("settings.booth.stateRunning")
                                        : t("settings.booth.stateReady")}
                                </span>
                                <Badge tone={booth.pinConfigured ? "success" : "warning"}>
                                    <KeyRound className="h-3 w-3" aria-hidden />
                                    {booth.pinConfigured
                                        ? t("settings.booth.passwordSet")
                                        : t("settings.booth.passwordUnset")}
                                </Badge>
                            </div>
                            <p className="m-0 mt-1 text-xs leading-relaxed text-fg-muted">
                                {active
                                    ? activeGame
                                        ? t("settings.booth.runningGame", { title: activeGame.title })
                                        : t("settings.booth.stateRunning")
                                    : t("settings.booth.startHelp", { chord })}
                            </p>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                                {chips.map(chip => (
                                    <span
                                        key={chip}
                                        className="rounded-md border border-edge bg-fill-subtle px-1.5 py-0.5 text-2xs text-fg-muted"
                                    >
                                        {chip}
                                    </span>
                                ))}
                            </div>
                        </div>

                        <div className="flex w-56 max-w-full shrink-0 flex-col gap-2">
                            {active ? (
                                <div className="rounded-md border border-edge bg-fill-subtle px-3 py-2">
                                    <div className="flex items-center gap-2 text-2xs font-medium text-fg-muted">
                                        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />
                                        {t("settings.booth.password")}
                                    </div>
                                    <div className="mt-1 text-2xs leading-relaxed text-fg-subtle">
                                        {t("settings.booth.exitHint", { chord })}
                                    </div>
                                </div>
                            ) : games.length === 0 ? (
                                <span className="text-right text-xs text-fg-subtle">{t("settings.booth.noGames")}</span>
                            ) : (
                                <>
                                    <Select
                                        value={selectedGameId}
                                        aria-label={t("settings.booth.game")}
                                        disabled={otherRunning}
                                        onChange={event => setGameId(event.target.value)}
                                    >
                                        {games.map(game => (
                                            <option key={game.gameId} value={game.gameId}>{game.title}</option>
                                        ))}
                                    </Select>
                                    <Button
                                        size="lg"
                                        variant="primary"
                                        fullWidth
                                        disabled={!booth.pinConfigured || otherRunning}
                                        onClick={() => void startBooth()}
                                    >
                                        <Play className="h-4 w-4" />
                                        {t("settings.booth.startAction")}
                                    </Button>
                                </>
                            )}
                        </div>
                    </div>

                    {!active && !booth.pinConfigured ? (
                        <div className="relative mt-3 flex flex-wrap items-center gap-2 rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
                            <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
                            <span className="min-w-0 flex-1">{t("settings.booth.pinRequiredHint")}</span>
                            <Button size="sm" variant="secondary" onClick={() => setPinDialog(true)}>
                                {t("settings.booth.passwordSetAction")}
                            </Button>
                        </div>
                    ) : null}

                    {otherRunning ? (
                        <div className="relative mt-3 flex items-center gap-2 rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
                            <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
                            <span>{t("booth.errors.gameRunning")}</span>
                        </div>
                    ) : null}

                    </div>

                {active ? (
                    <div className="mb-1 mt-4 flex items-start gap-2 rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
                        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                        <span>{t("booth.errors.sessionRunning")}</span>
                    </div>
                ) : null}

                <Section className="pt-2" title={t("settings.booth.groupAccess")} icon={<KeyRound className="h-4 w-4" />}>
                    <SettingRow
                        label={t("settings.booth.password")}
                        labelAddon={
                            <Badge tone={booth.pinConfigured ? "success" : "neutral"}>
                                {booth.pinConfigured
                                    ? t("settings.booth.passwordSet")
                                    : t("settings.booth.passwordUnset")}
                            </Badge>
                        }
                        description={t("settings.booth.passwordHelp")}
                    >
                        {booth.pinConfigured ? (
                            <div className="flex w-full items-center gap-2">
                                <Button
                                    size="md"
                                    variant="secondary"
                                    className="min-w-0 flex-1"
                                    disabled={locked}
                                    onClick={() => setPinDialog(true)}
                                >
                                    <KeyRound className="h-4 w-4" />
                                    {t("settings.booth.passwordChangeAction")}
                                </Button>
                                <Button
                                    size="md"
                                    variant="ghost"
                                    className="shrink-0 text-danger hover:bg-danger/10 hover:text-danger"
                                    disabled={locked}
                                    onClick={async () => {
                                        if (await props.onPin(null)) {
                                            props.notify("success", t("settings.booth.passwordRemoved"));
                                        }
                                    }}
                                >
                                    {t("settings.booth.passwordRemove")}
                                </Button>
                            </div>
                        ) : (
                            <Button
                                size="md"
                                variant="secondary"
                                fullWidth
                                disabled={locked}
                                onClick={() => setPinDialog(true)}
                            >
                                <KeyRound className="h-4 w-4" />
                                {t("settings.booth.passwordSetAction")}
                            </Button>
                        )}
                    </SettingRow>
                </Section>

                <Section title={t("settings.booth.idleReset")} icon={<TimerReset className="h-4 w-4" />}>
                    <SettingRow
                        label={t("settings.booth.idleTimeout")}
                        description={t("settings.booth.idleResetHelp")}
                    >
                        <Select
                            value={String(settings.idleTimeoutSeconds)}
                            aria-label={t("settings.booth.idleTimeout")}
                            disabled={locked}
                            onChange={event => {
                                void props.onUpdate({ idleTimeoutSeconds: Number(event.target.value) });
                            }}
                        >
                            {idleOptions.map(seconds => (
                                <option key={seconds} value={seconds}>{idleLabel(seconds)}</option>
                            ))}
                        </Select>
                    </SettingRow>
                    <SettingRow
                        label={t("settings.booth.warning")}
                        description={t("settings.booth.warningHelp")}
                    >
                        <Select
                            value={String(settings.warningSeconds)}
                            aria-label={t("settings.booth.warning")}
                            disabled={locked}
                            onChange={event => {
                                void props.onUpdate({ warningSeconds: Number(event.target.value) });
                            }}
                        >
                            {warningOptions.map(seconds => (
                                <option key={seconds} value={seconds}>
                                    {warningLabel(seconds)}
                                </option>
                            ))}
                        </Select>
                    </SettingRow>
                    <SettingRow
                        label={t("settings.booth.clearSaves")}
                        description={t("settings.booth.clearSavesHelp")}
                    >
                        {toggle(
                            t("settings.booth.clearSaves"),
                            settings.clearSaves,
                            value => void props.onUpdate({ clearSaves: value }),
                        )}
                    </SettingRow>
                    <SettingRow
                        label={t("settings.booth.clearProgress")}
                        description={t("settings.booth.clearProgressHelp")}
                    >
                        {toggle(
                            t("settings.booth.clearProgress"),
                            settings.clearProgress,
                            value => void props.onUpdate({ clearProgress: value }),
                        )}
                    </SettingRow>
                </Section>

                <Section title={t("settings.booth.sound")} icon={<Volume2 className="h-4 w-4" />}>
                    <SettingRow
                        label={t("settings.booth.muteUntilInput")}
                        description={t("settings.booth.muteUntilInputHelp")}
                    >
                        {toggle(
                            t("settings.booth.muteUntilInput"),
                            settings.audio.muteUntilInput,
                            value => void props.onUpdate({ audio: { ...settings.audio, muteUntilInput: value } }),
                            settings.audio.alwaysMuted,
                        )}
                    </SettingRow>
                    <SettingRow
                        label={t("settings.booth.muteAfterReset")}
                        description={t("settings.booth.muteAfterResetHelp")}
                    >
                        {toggle(
                            t("settings.booth.muteAfterReset"),
                            settings.audio.muteAfterReset,
                            value => void props.onUpdate({ audio: { ...settings.audio, muteAfterReset: value } }),
                            settings.audio.alwaysMuted,
                        )}
                    </SettingRow>
                    <SettingRow
                        label={t("settings.booth.alwaysMuted")}
                        description={t("settings.booth.alwaysMutedHelp")}
                    >
                        {toggle(
                            t("settings.booth.alwaysMuted"),
                            settings.audio.alwaysMuted,
                            value => void props.onUpdate({ audio: { ...settings.audio, alwaysMuted: value } }),
                        )}
                    </SettingRow>
                </Section>

                <Section title={t("settings.booth.groupSystem")} icon={<MonitorCog className="h-4 w-4" />}>
                    <SettingRow
                        label={t("settings.booth.keepScreenAwake")}
                        description={t("settings.booth.keepScreenAwakeHelp")}
                    >
                        {toggle(
                            t("settings.booth.keepScreenAwake"),
                            settings.keepScreenAwake,
                            value => void props.onUpdate({ keepScreenAwake: value }),
                        )}
                    </SettingRow>
                    <SettingRow
                        label={t("settings.booth.restartOnCrash")}
                        description={t("settings.booth.restartOnCrashHelp")}
                    >
                        {toggle(
                            t("settings.booth.restartOnCrash"),
                            settings.restartOnCrash,
                            value => void props.onUpdate({ restartOnCrash: value }),
                        )}
                    </SettingRow>
                </Section>
            </div>

            {pinDialog ? (
                <BoothPinDialog
                    notify={props.notify}
                    onClose={() => setPinDialog(false)}
                    onSave={pin => props.onPin(pin)}
                />
            ) : null}
        </div>
    );
}

function BoothPinDialog(props: {
    onClose: () => void;
    onSave: (pin: string) => Promise<boolean>;
    notify: (kind: "info" | "success" | "error", message: string) => void;
}) {
    const [pin, setPin] = useState("");
    const [confirmation, setConfirmation] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const { min, max } = BOOTH_LIMITS.pinLength;

    const submit = async (): Promise<void> => {
        if (pin.length < min || pin.length > max) {
            setError(t("booth.errors.pinInvalid", { min, max }));
            return;
        }
        if (pin !== confirmation) {
            setError(t("settings.booth.passwordMismatch"));
            return;
        }
        setBusy(true);
        const saved = await props.onSave(pin);
        setBusy(false);
        if (saved) {
            props.notify("success", t("settings.booth.passwordSaved"));
            props.onClose();
        }
    };

    return (
        <Modal
            title={t("settings.booth.passwordDialogTitle")}
            onClose={props.onClose}
            size="sm"
            footer={
                <>
                    <Button onClick={props.onClose}>{t("common.cancel")}</Button>
                    <Button variant="primary" disabled={busy} onClick={() => void submit()}>
                        {t("common.confirm")}
                    </Button>
                </>
            }
        >
            <form
                className="flex flex-col gap-3"
                onSubmit={event => {
                    event.preventDefault();
                    void submit();
                }}
            >
                <p className="m-0 text-sm text-fg-muted">{t("settings.booth.passwordDialogHelp")}</p>
                <label className="flex flex-col gap-1">
                    <span className={TEXT.label}>{t("settings.booth.passwordField")}</span>
                    <Input
                        type="password"
                        autoFocus
                        autoComplete="new-password"
                        maxLength={max}
                        value={pin}
                        onChange={event => {
                            setPin(event.target.value);
                            setError(null);
                        }}
                    />
                </label>
                <label className="flex flex-col gap-1">
                    <span className={TEXT.label}>{t("settings.booth.passwordConfirm")}</span>
                    <Input
                        type="password"
                        autoComplete="new-password"
                        maxLength={max}
                        value={confirmation}
                        onChange={event => {
                            setConfirmation(event.target.value);
                            setError(null);
                        }}
                    />
                </label>
                {error ? <p className="m-0 text-sm text-danger">{error}</p> : null}
            </form>
        </Modal>
    );
}