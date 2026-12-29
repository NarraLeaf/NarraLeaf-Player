// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { LibraryGame, LibraryLayout } from "@narraleaf/player-launcher-protocol";
import { t } from "../i18n";
import { TouchLayoutContext } from "../layout/touch";
import { LibraryPage } from "./LibraryPage";

class ResizeObserverStub implements ResizeObserver {
    constructor(_callback: ResizeObserverCallback) {}
    observe(_target: Element, _options?: ResizeObserverOptions): void {}
    unobserve(_target: Element): void {}
    disconnect(): void {}
}

beforeAll(() => {
    Object.defineProperty(globalThis, "ResizeObserver", {
        value: ResizeObserverStub,
        configurable: true,
        writable: true,
    });
});

afterAll(() => {
    delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
});

afterEach(cleanup);

function makeGame(index: number): LibraryGame {
    return {
        gameId: `game-${index}`,
        title: `Game ${index}`,
        author: "NarraLeaf",
        version: "1.0.0",
        hostApi: 1,
        accentColor: null,
        capabilities: { quickStart: true },
        installedAt: "2026-01-01T00:00:00.000Z",
        installDir: `/games/game-${index}`,
        saveFilePath: `/saves/game-${index}.nlsave`,
        lastPlayedAt: null,
        launchCount: 0,
        launchModeOverride: null,
        effectiveLaunchMode: "start",
        saveCount: 0,
        latestSaveAt: null,
        latestSaveId: null,
        latestLine: null,
        latestSpeaker: null,
        signer: null,
        iconUrls: {},
    };
}

const game = makeGame(1);

const layout: LibraryLayout = {
    groups: [{ id: "main", name: "", tiles: [{ gameId: game.gameId, size: "medium" }] }],
};

function renderPage(options: { touch: boolean; games?: LibraryGame[]; layout?: LibraryLayout }) {
    const onLaunch = vi.fn();
    const onMenu = vi.fn();
    const games = options.games ?? [game];
    render(
        <TouchLayoutContext.Provider value={options.touch}>
            <LibraryPage
                games={games}
                layout={options.layout ?? layout}
                running={new Set()}
                installing={false}
                dragAndDrop={false}
                reviewHint={() => undefined}
                launchLabel={() => "Start"}
                renamingGroupId={null}
                onRenamingGroupChange={vi.fn()}
                onImport={vi.fn()}
                {...(options.touch ? { onOpenSettings: vi.fn() } : {})}
                onLaunch={onLaunch}
                onMenu={onMenu}
                onLayoutChange={vi.fn()}
            />
        </TouchLayoutContext.Provider>,
    );
    return { onLaunch, onMenu };
}

describe("LibraryPage touch menu", () => {
    it("renders a visible tile action and forwards an anchored menu request", () => {
        const { onLaunch, onMenu } = renderPage({ touch: true });

        const menu = screen.getByRole("button", { name: t("launcher.tile.moreActions") });
        expect(menu.className).toContain("h-12");
        expect(menu.className).toContain("w-12");

        fireEvent.click(menu);
        expect(onMenu).toHaveBeenCalledTimes(1);
        expect(onMenu.mock.calls[0]?.[0]).toBe(game);
        expect(onMenu.mock.calls[0]?.[2]).toBe(true);
        expect(onLaunch).not.toHaveBeenCalled();
    });
});

describe("LibraryPage touch group targets", () => {
    it("gives the group name and action buttons a 48px hit area", () => {
        renderPage({
            touch: true,
            layout: { groups: [{ id: "main", name: "Main", tiles: [{ gameId: game.gameId, size: "medium" }] }] },
        });

        const rename = screen.getByRole("button", { name: "Main" });
        const actions = screen.getByRole("button", { name: t("launcher.group.actions") });
        expect(rename.className).toContain("h-12");
        expect(actions.className).toContain("h-12");
        expect(actions.className).toContain("w-12");
        expect(actions.querySelector("svg")?.getAttribute("class")).toContain("h-4");
        expect(actions.querySelector("svg")?.getAttribute("class")).toContain("w-4");
    });
});

describe("LibraryPage paging", () => {
    it("splits a group into pages and reports which page is up", () => {
        const games = Array.from({ length: 8 }, (_, index) => makeGame(index + 1));
        renderPage({
            touch: false,
            games,
            layout: {
                groups: [{
                    id: "main",
                    name: "Main",
                    tiles: games.map(entry => ({ gameId: entry.gameId, size: "medium" as const })),
                }],
            },
        });

        // jsdom reports a zero-sized stage, so the page falls back to its smallest scale and the
        // desktop page of six still splits eight games across two pages.
        const status = screen.getByRole("status");
        expect(status.textContent).toBe(t("launcher.pages.page", { current: 1, total: 2 }));
    });

    it("keeps the pages of two groups apart", () => {
        const games = [makeGame(1), makeGame(2)];
        renderPage({
            touch: false,
            games,
            layout: {
                groups: [
                    { id: "a", name: "A", tiles: [{ gameId: "game-1", size: "medium" }] },
                    { id: "b", name: "B", tiles: [{ gameId: "game-2", size: "medium" }] },
                ],
            },
        });

        expect(screen.getAllByRole("region")).toHaveLength(2);
        expect(screen.getByRole("status").textContent).toBe(t("launcher.pages.page", { current: 1, total: 2 }));
    });
});

describe("LibraryPage search", () => {
    it("flattens the library to the matching tiles", () => {
        const games = [makeGame(1), makeGame(2)];
        renderPage({
            touch: false,
            games,
            layout: { groups: [{ id: "main", name: "", tiles: games.map(entry => ({ gameId: entry.gameId, size: "medium" as const })) }] },
        });

        fireEvent.change(screen.getByLabelText(t("launcher.search.placeholder")), { target: { value: "Game 2" } });
        expect(screen.getByText("Game 2")).toBeTruthy();
        expect(screen.queryByText("Game 1")).toBeNull();
        expect(screen.queryByRole("status")).toBeNull();
    });
});
