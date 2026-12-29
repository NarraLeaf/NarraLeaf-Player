import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type MouseEvent } from "react";
import { ArrowDown, ArrowUp, Loader2, MoreHorizontal, Pencil, Plus, Search, Settings, X } from "lucide-react";
import {
    moveGroup,
    moveTile,
    renameGroup,
    GROUP_NAME_MAX_LENGTH,
    type LayoutGroup,
    type LibraryGame,
    type LibraryLayout,
    type TileDestination,
} from "@narraleaf/player-launcher-protocol";
import { t } from "../i18n";
import { Tile, type DropSide } from "../components/Tile";
import { ContextMenu, type MenuEntry } from "../ui/ContextMenu";
import { MenuSheet } from "../ui/BottomSheet";
import { useBackLayer } from "../ui/backStack";
import { Button, Input, TEXT } from "../ui/controls";
import { cn } from "../ui/cn";
import { PRODUCT_MARK_SRC } from "../layout/AppShell";
import { AppBar, AppBarButton, BackButton } from "../layout/MobileShell";
import { pagedGrid } from "../layout/pagedGrid";
import { useTouchLayout } from "../layout/touch";

/** The drag payload type. Anything else (files from the desktop) is left to the window's importer. */
const TILE_DRAG_TYPE = "application/x-narraleaf-tile";

/** A wheel or trackpad gesture turns a page once it has scrolled this far, in px. */
const WHEEL_TURN_PX = 60;
/** How long the page waits after the last wheel event before the next gesture may turn a page. */
const WHEEL_SETTLE_MS = 180;
/** A swipe turns a page once it has travelled this far, in px. */
const SWIPE_TURN_PX = 50;
/** A swipe that starts this close to a side edge belongs to the system's own gesture, not a page turn. */
const EDGE_GUARD_PX = 24;
/** A desktop window taller than it is wide takes two columns of three rows. */
const DESKTOP_PORTRAIT_ROWS = [3];
/** The group heading's touch target on phone layouts. */
const TOUCH_HEAD_HEIGHT = 48;

type DropTarget =
    | { kind: "tile"; groupId: string; gameId: string; side: DropSide }
    | { kind: "groupEnd"; groupId: string }
    | { kind: "newGroup" };

/** One page of the track: a slice of one group, with what its heading has to say about the slice. */
type PageEntry = {
    group: LayoutGroup;
    /** This page's position in its group, from zero, and how many pages the group takes. */
    index: number;
    total: number;
    gameIds: string[];
};

/**
 * The library: pages of same-sized 16:9 tiles, turned sideways.
 *
 * A page is a fixed-ratio box scaled to the area it sits in, so every tile on it is the same size
 * and the box keeps its proportions at any window shape; whatever the window has to spare becomes
 * blank margin and draws nothing. The box is invisible and clips the track, so at rest only the
 * current page shows and a page sliding out leaves through the box's edge. Three columns by two
 * rows on a landscape window, two columns on an upright one. The dots under the box say which page
 * is up; they are a hint, not a control.
 *
 * Groups keep their order and each takes as many pages as its tiles need. Searching flattens the
 * library to the matching tiles in one scrolling grid and turns paging and rearranging off, since a
 * page position among filtered tiles would be ambiguous. Tiles drag between and within groups on
 * the page in view; while a drag runs, the dots row becomes the target that starts a new group, so
 * the box keeps its shape.
 *
 * In the phone layout the header is an app bar (search, settings), importing is a floating button,
 * and tiles do not drag: the visible tile menu button (and long press) opens the menu, and "Move to
 * group" plus the group menu arrange them.
 */
export function LibraryPage(props: {
    games: LibraryGame[];
    layout: LibraryLayout;
    running: ReadonlySet<string>;
    installing: boolean;
    /** Whether the host installs packages dropped on the window, so the empty state can say so. */
    dragAndDrop: boolean;
    reviewHint: (game: LibraryGame) => string | undefined;
    launchLabel: (game: LibraryGame) => string;
    renamingGroupId: string | null;
    onRenamingGroupChange: (groupId: string | null) => void;
    onImport: () => void;
    /** The phone layout's settings button. */
    onOpenSettings?: () => void;
    onLaunch: (game: LibraryGame) => void;
    onMenu: (game: LibraryGame, event: MouseEvent<HTMLElement>, anchored: boolean) => void;
    onLayoutChange: (layout: LibraryLayout) => void;
}) {
    const [query, setQuery] = useState("");
    const [draggingId, setDraggingId] = useState<string | null>(null);
    const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
    const [groupMenu, setGroupMenu] = useState<{ groupId: string; x: number; y: number } | null>(null);
    const touch = useTouchLayout();
    const [searchOpen, setSearchOpen] = useState(false);
    const closeSearch = (): void => {
        setSearchOpen(false);
        setQuery("");
    };
    useBackLayer(touch && searchOpen, closeSearch);

    const rootRef = useRef<HTMLDivElement | null>(null);
    const stageRef = useRef<HTMLDivElement | null>(null);
    const [area, setArea] = useState({ width: 0, height: 0 });
    const needle = query.trim().toLocaleLowerCase();
    const byId = useMemo(() => new Map(props.games.map(game => [game.gameId, game])), [props.games]);
    const searching = needle !== "";

    // The stage only exists while the pages are on screen, so the area is measured again whenever
    // searching replaces it.
    useLayoutEffect(() => {
        const stage = stageRef.current;
        if (!stage) {
            return;
        }
        const measure = (): void => {
            const rect = stage.getBoundingClientRect();
            setArea(current => (current.width === rect.width && current.height === rect.height
                ? current
                : { width: rect.width, height: rect.height }));
        };
        measure();
        if (typeof ResizeObserver !== "function") {
            return;
        }
        const observer = new ResizeObserver(measure);
        observer.observe(stage);
        return () => observer.disconnect();
    }, [searching]);

    const grid = useMemo(() => pagedGrid({
        width: area.width,
        height: area.height,
        orientation: area.height > area.width ? "portrait" : "landscape",
        portraitRows: touch ? undefined : DESKTOP_PORTRAIT_ROWS,
        minHeadHeight: touch ? TOUCH_HEAD_HEIGHT : 0,
    }), [area.width, area.height, touch]);

    const matches = useMemo(() => {
        if (!searching) {
            return [];
        }
        return props.layout.groups
            .flatMap(group => group.tiles)
            .filter(tile => {
                const game = byId.get(tile.gameId);
                return game !== undefined
                    && [game.title, game.author, game.gameId].some(value => value.toLocaleLowerCase().includes(needle));
            });
    }, [props.layout, byId, needle, searching]);

    const pages = useMemo(
        () => buildPages(props.layout.groups, grid.columns * grid.rows),
        [props.layout.groups, grid.columns, grid.rows],
    );
    const [page, setPage] = useState(0);
    const current = Math.max(0, Math.min(page, pages.length - 1));
    const turn = (delta: number): void => {
        setPage(next => Math.max(0, Math.min(pages.length - 1, next + delta)));
    };
    const turnRef = useRef(turn);
    turnRef.current = turn;

    // The arrow keys turn a page from anywhere in the window, so the listener is on the window
    // rather than the page: focus often sits in the sidebar, which is not inside this page.
    useEffect(() => {
        if (searching) {
            return;
        }
        const onKeyDown = (event: KeyboardEvent): void => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
                return;
            }
            if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) {
                return;
            }
            const target = event.target;
            if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
                return;
            }
            // An open menu or dialog owns the arrow keys.
            if (document.querySelector('[role="menu"], [role="dialog"]')) {
                return;
            }
            event.preventDefault();
            turnRef.current(event.key === "ArrowRight" ? 1 : -1);
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [searching]);

    // One gesture turns one page: the budget is spent and the gesture is locked until the wheel
    // goes quiet, so a trackpad that keeps sending deltas cannot run through the library.
    useEffect(() => {
        const root = rootRef.current;
        if (!root || searching) {
            return;
        }
        const gesture = { budget: 0, locked: false, timer: 0 };
        const onWheel = (event: WheelEvent): void => {
            window.clearTimeout(gesture.timer);
            gesture.timer = window.setTimeout(() => {
                gesture.budget = 0;
                gesture.locked = false;
            }, WHEEL_SETTLE_MS);
            if (gesture.locked) {
                return;
            }
            gesture.budget += Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
            if (Math.abs(gesture.budget) < WHEEL_TURN_PX) {
                return;
            }
            const delta = gesture.budget > 0 ? 1 : -1;
            gesture.budget = 0;
            gesture.locked = true;
            turnRef.current(delta);
        };
        root.addEventListener("wheel", onWheel, { passive: true });
        return () => {
            window.clearTimeout(gesture.timer);
            root.removeEventListener("wheel", onWheel);
        };
    }, [searching]);

    useEffect(() => {
        const root = rootRef.current;
        if (!root || searching) {
            return;
        }
        let from: { x: number; y: number } | null = null;
        const onStart = (event: TouchEvent): void => {
            const point = event.touches[0];
            if (!point) {
                return;
            }
            const atEdge = point.clientX < EDGE_GUARD_PX || point.clientX > window.innerWidth - EDGE_GUARD_PX;
            from = atEdge ? null : { x: point.clientX, y: point.clientY };
        };
        const onEnd = (event: TouchEvent): void => {
            const start = from;
            from = null;
            const point = event.changedTouches[0];
            if (!start || !point) {
                return;
            }
            const across = point.clientX - start.x;
            const down = point.clientY - start.y;
            if (Math.abs(across) < SWIPE_TURN_PX || Math.abs(across) <= Math.abs(down)) {
                return;
            }
            turnRef.current(across < 0 ? 1 : -1);
        };
        root.addEventListener("touchstart", onStart, { passive: true });
        root.addEventListener("touchend", onEnd, { passive: true });
        return () => {
            root.removeEventListener("touchstart", onStart);
            root.removeEventListener("touchend", onEnd);
        };
    }, [searching]);

    const settingsButton = touch && props.onOpenSettings ? (
        <AppBarButton onClick={props.onOpenSettings} aria-label={t("launcher.nav.settings")}>
            <Settings className="h-5 w-5" />
        </AppBarButton>
    ) : null;
    const importButton = touch ? (
        <AppBarButton onClick={props.onImport} disabled={props.installing} aria-label={t("launcher.importGame")}>
            {props.installing ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className="h-5 w-5" />}
        </AppBarButton>
    ) : null;
    const productMark = (
        <span className="grid h-12 w-12 shrink-0 place-items-center">
            <img src={PRODUCT_MARK_SRC} className="h-6 w-6" alt="" aria-hidden draggable={false} />
        </span>
    );

    if (props.games.length === 0) {
        const empty = <EmptyLibrary installing={props.installing} dragAndDrop={props.dragAndDrop} onImport={props.onImport} />;
        return touch ? (
            <div className="flex h-full w-full flex-col">
                <AppBar leading={productMark} title={t("common.appName")} actions={settingsButton} />
                <div className="min-h-0 flex-1">{empty}</div>
            </div>
        ) : empty;
    }

    const endDrag = (): void => {
        setDraggingId(null);
        setDropTarget(null);
    };

    const isTileDrag = (event: DragEvent): boolean => event.dataTransfer.types.includes(TILE_DRAG_TYPE);

    const commitDrop = (): void => {
        if (!draggingId || !dropTarget) {
            endDrag();
            return;
        }
        let destination: TileDestination | null = null;
        if (dropTarget.kind === "newGroup") {
            destination = { kind: "newGroup", groupIndex: props.layout.groups.length };
        } else if (dropTarget.kind === "groupEnd") {
            const group = props.layout.groups.find(entry => entry.id === dropTarget.groupId);
            destination = group ? { kind: "group", groupId: group.id, index: group.tiles.length } : null;
        } else {
            const group = props.layout.groups.find(entry => entry.id === dropTarget.groupId);
            const index = group?.tiles.findIndex(tile => tile.gameId === dropTarget.gameId) ?? -1;
            destination = group && index >= 0
                ? { kind: "group", groupId: group.id, index: dropTarget.side === "before" ? index : index + 1 }
                : null;
        }
        if (destination) {
            props.onLayoutChange(moveTile(props.layout, draggingId, destination));
        }
        endDrag();
    };

    const renderTile = (gameId: string, groupId: string | null) => {
        const game = byId.get(gameId);
        if (!game) {
            return null;
        }
        const arrangeable = groupId !== null && !touch && !searching;
        const dropSide = dropTarget?.kind === "tile" && dropTarget.gameId === gameId && draggingId !== gameId
            ? dropTarget.side
            : null;
        return (
            <Tile
                key={gameId}
                game={game}
                running={props.running.has(gameId)}
                launchLabel={props.launchLabel(game)}
                review={props.reviewHint(game)}
                draggable={arrangeable}
                dragging={draggingId === gameId}
                dropSide={dropSide}
                onLaunch={() => props.onLaunch(game)}
                onMenu={(event, anchored) => {
                    // A touch long-press starts a drag and opens the context menu together, and the
                    // drag never ends; a menu and a drag are never meant to be live at once.
                    endDrag();
                    props.onMenu(game, event, anchored);
                }}
                {...(arrangeable ? {
                    onDragStart: (event: DragEvent<HTMLDivElement>) => {
                        event.dataTransfer.setData(TILE_DRAG_TYPE, gameId);
                        event.dataTransfer.effectAllowed = "move";
                        setDraggingId(gameId);
                    },
                    onDragOver: (event: DragEvent<HTMLDivElement>, side: DropSide) => {
                        if (!isTileDrag(event)) {
                            return;
                        }
                        event.preventDefault();
                        event.stopPropagation();
                        event.dataTransfer.dropEffect = "move";
                        if (dropTarget?.kind !== "tile" || dropTarget.gameId !== gameId || dropTarget.side !== side) {
                            setDropTarget({ kind: "tile", groupId, gameId, side });
                        }
                    },
                    onDragEnd: endDrag,
                } : {})}
            />
        );
    };

    const groupMenuGroup = groupMenu ? props.layout.groups.find(group => group.id === groupMenu.groupId) : undefined;
    const groupMenuIndex = groupMenuGroup ? props.layout.groups.indexOf(groupMenuGroup) : -1;
    const groupEntries = (group: LayoutGroup, index: number): MenuEntry[] => [
        {
            kind: "item",
            label: t("launcher.group.rename"),
            icon: <Pencil className="h-4 w-4" />,
            onSelect: () => props.onRenamingGroupChange(group.id),
        },
        { kind: "separator" },
        {
            kind: "item",
            label: t("launcher.group.moveUp"),
            icon: <ArrowUp className="h-4 w-4" />,
            disabled: index <= 0,
            onSelect: () => props.onLayoutChange(moveGroup(props.layout, group.id, index - 1)),
        },
        {
            kind: "item",
            label: t("launcher.group.moveDown"),
            icon: <ArrowDown className="h-4 w-4" />,
            disabled: index >= props.layout.groups.length - 1,
            onSelect: () => props.onLayoutChange(moveGroup(props.layout, group.id, index + 1)),
        },
    ];

    const rootStyle = { "--nl-unit": `${grid.unit}px` } as CSSProperties;
    const boxStyle: CSSProperties = { width: grid.pageWidth, height: grid.pageHeight };
    const pageStyle: CSSProperties = { ...boxStyle, padding: grid.inset };
    const gridStyle: CSSProperties = {
        gridTemplateColumns: `repeat(${grid.columns}, ${grid.tileWidth}px)`,
        gap: grid.gap,
    };
    const headStyle: CSSProperties = { height: grid.headHeight, marginBottom: grid.headMargin };

    return (
        <div
            ref={rootRef}
            className={cn("nl-library relative flex h-full w-full flex-col overflow-hidden text-fg")}
            style={rootStyle}
        >
            {touch ? (
                searchOpen ? (
                    <AppBar leading={<BackButton onClick={closeSearch} />}>
                        <input
                            autoFocus
                            value={query}
                            onChange={event => setQuery(event.target.value)}
                            placeholder={t("launcher.search.placeholder")}
                            aria-label={t("launcher.search.placeholder")}
                            enterKeyHint="search"
                            className="h-12 min-w-0 flex-1 cursor-text border border-transparent bg-transparent px-1 text-base text-fg placeholder-fg-subtle outline-none focus:border-primary"
                        />
                        {query ? (
                            <AppBarButton onClick={() => setQuery("")} aria-label={t("launcher.search.clear")}>
                                <X className="h-5 w-5" />
                            </AppBarButton>
                        ) : null}
                    </AppBar>
                ) : (
                    <AppBar
                        leading={productMark}
                        title={t("common.appName")}
                        actions={
                            <>
                                <AppBarButton onClick={() => setSearchOpen(true)} aria-label={t("launcher.search.open")}>
                                    <Search className="h-5 w-5" />
                                </AppBarButton>
                                {importButton}
                                {settingsButton}
                            </>
                        }
                    />
                )
            ) : (
                <div className="mb-3 flex shrink-0 items-center gap-2 px-6 pt-4">
                    <div className="min-w-0 flex-1">
                        <Input
                            size="sm"
                            value={query}
                            onChange={event => setQuery(event.target.value)}
                            onKeyDown={event => {
                                if (event.key === "Escape" && query !== "") {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    setQuery("");
                                }
                            }}
                            placeholder={t("launcher.search.placeholder")}
                            aria-label={t("launcher.search.placeholder")}
                            leftIcon={<Search className="h-4 w-4" />}
                            rightIcon={query ? <X className="h-4 w-4" /> : undefined}
                            rightIconLabel={t("launcher.search.clear")}
                            onRightIconClick={query ? () => setQuery("") : undefined}
                            // Borderless until focused, as in Studio: a box spanning the header would
                            // compete with the grid for attention.
                            className="border-transparent bg-transparent"
                        />
                    </div>
                    <Button size="sm" variant="primary" onClick={props.onImport} disabled={props.installing}>
                        <Plus className="h-3.5 w-3.5" />
                        {props.installing ? t("launcher.importing") : t("launcher.importGame")}
                    </Button>
                </div>
            )}

            {searching ? (
                <div className={cn("nl-scroll-lane min-h-0 flex-1 overflow-y-auto", touch ? "px-4 pb-[calc(1.5rem+var(--nl-inset-bottom))] pt-1" : "px-6 pb-6")}>
                    {matches.length === 0 ? (
                        <div className="px-3 py-10 text-center text-sm text-fg-muted">
                            {t("launcher.search.noMatch", { query: query.trim() })}
                        </div>
                    ) : (
                        <div className="grid" style={{ ...gridStyle, width: grid.pageWidth }}>
                            {matches.map(tile => renderTile(tile.gameId, null))}
                        </div>
                    )}
                </div>
            ) : (
                <>
                    <div ref={stageRef} className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
                        <div className="nl-page-box relative flex-none overflow-hidden" style={boxStyle}>
                            <div
                                className="nl-page-track absolute left-0 top-0 flex h-full transition-transform duration-[260ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]"
                                style={{ transform: `translateX(${-current * grid.pageWidth}px)` }}
                            >
                                {pages.map((entry, index) => (
                                    <section
                                        key={`${entry.group.id}-${entry.index}`}
                                        aria-label={entry.group.name || t("launcher.group.unnamed")}
                                        className="nl-page flex-none"
                                        style={pageStyle}
                                        inert={index !== current}
                                    >
                                        <PageHeading
                                            group={entry.group}
                                            part={entry.total > 1 ? `${entry.index + 1} / ${entry.total}` : ""}
                                            soleGroup={props.layout.groups.length === 1}
                                            touch={touch}
                                            editing={props.renamingGroupId === entry.group.id}
                                            style={headStyle}
                                            onEdit={() => props.onRenamingGroupChange(entry.group.id)}
                                            onCommit={name => {
                                                props.onRenamingGroupChange(null);
                                                if (name !== entry.group.name) {
                                                    props.onLayoutChange(renameGroup(props.layout, entry.group.id, name));
                                                }
                                            }}
                                            onCancel={() => props.onRenamingGroupChange(null)}
                                            onMenu={event => {
                                                const rect = event.currentTarget.getBoundingClientRect();
                                                setGroupMenu({ groupId: entry.group.id, x: rect.left, y: rect.bottom + 4 });
                                            }}
                                        />
                                        <div
                                            className="grid"
                                            style={gridStyle}
                                            onDragOver={event => {
                                                if (!draggingId || !isTileDrag(event)) {
                                                    return;
                                                }
                                                event.preventDefault();
                                                event.dataTransfer.dropEffect = "move";
                                                if (dropTarget?.kind !== "groupEnd" || dropTarget.groupId !== entry.group.id) {
                                                    setDropTarget({ kind: "groupEnd", groupId: entry.group.id });
                                                }
                                            }}
                                            onDrop={event => {
                                                if (isTileDrag(event)) {
                                                    event.preventDefault();
                                                    commitDrop();
                                                }
                                            }}
                                        >
                                            {entry.gameIds.map(gameId => renderTile(gameId, entry.group.id))}
                                        </div>
                                    </section>
                                ))}
                            </div>
                        </div>
                    </div>

                    {draggingId ? (
                        <div
                            className={cn(
                                "flex h-11 shrink-0 items-center justify-center border-t border-dashed text-sm transition-colors duration-150",
                                dropTarget?.kind === "newGroup"
                                    ? "border-primary bg-fill text-fg"
                                    : "border-edge-strong text-fg-muted",
                            )}
                            onDragOver={event => {
                                if (!isTileDrag(event)) {
                                    return;
                                }
                                event.preventDefault();
                                event.dataTransfer.dropEffect = "move";
                                if (dropTarget?.kind !== "newGroup") {
                                    setDropTarget({ kind: "newGroup" });
                                }
                            }}
                            onDrop={event => {
                                if (isTileDrag(event)) {
                                    event.preventDefault();
                                    commitDrop();
                                }
                            }}
                        >
                            {t("launcher.group.dropNew")}
                        </div>
                    ) : (
                        <div className={cn("flex shrink-0 items-center justify-center gap-2.5", touch ? "h-8" : "h-11")} aria-hidden>
                            {pages.map((entry, index) => (
                                <span
                                    key={`${entry.group.id}-${entry.index}`}
                                    className={cn("h-[7px] w-[7px] rounded-full transition-colors duration-150", index === current ? "bg-primary" : "bg-white/20")}
                                />
                            ))}
                        </div>
                    )}
                    <span role="status" className="sr-only">
                        {t("launcher.pages.page", { current: current + 1, total: pages.length })}
                    </span>
                </>
            )}

            {groupMenu && groupMenuGroup ? (
                touch ? (
                    <MenuSheet
                        label={groupMenuGroup.name || t("launcher.group.unnamed")}
                        header={<div className="px-4 pb-2 pt-1 text-base font-medium text-fg">{groupMenuGroup.name || t("launcher.group.unnamed")}</div>}
                        entries={groupEntries(groupMenuGroup, groupMenuIndex)}
                        onClose={() => setGroupMenu(null)}
                    />
                ) : (
                    <ContextMenu
                        x={groupMenu.x}
                        y={groupMenu.y}
                        onClose={() => setGroupMenu(null)}
                        entries={groupEntries(groupMenuGroup, groupMenuIndex)}
                    />
                )
            ) : null}
        </div>
    );
}

/** Splits every group into pages of `capacity` tiles; a group never shares a page with another. */
function buildPages(groups: readonly LayoutGroup[], capacity: number): PageEntry[] {
    const pages: PageEntry[] = [];
    for (const group of groups) {
        const total = Math.max(1, Math.ceil(group.tiles.length / capacity));
        for (let index = 0; index < total; index += 1) {
            pages.push({
                group,
                index,
                total,
                gameIds: group.tiles.slice(index * capacity, (index + 1) * capacity).map(tile => tile.gameId),
            });
        }
    }
    return pages;
}

/**
 * A page's heading: the group's name, how many games it holds, which slice of it this page is, and
 * the group's actions. The name is renamed in place. An unnamed group that is the only group shows
 * its placeholder only on hover, so a library nobody has organized looks like one plain page.
 */
function PageHeading(props: {
    group: LayoutGroup;
    part: string;
    soleGroup: boolean;
    /** Phone layout: a sole unnamed group draws no heading text, and the heading is a touch target. */
    touch: boolean;
    editing: boolean;
    style: CSSProperties;
    onEdit: () => void;
    onCommit: (name: string) => void;
    onCancel: () => void;
    onMenu: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
    const [draft, setDraft] = useState(props.group.name);
    const inputRef = useRef<HTMLInputElement | null>(null);
    const named = props.group.name !== "";

    useEffect(() => {
        if (props.editing) {
            setDraft(props.group.name);
            requestAnimationFrame(() => {
                inputRef.current?.focus();
                inputRef.current?.select();
            });
        }
    }, [props.editing, props.group.name]);

    if (props.editing) {
        return (
            <div className="flex max-w-xs items-center" style={props.style}>
                <Input
                    ref={inputRef}
                    size={props.touch ? "lg" : "sm"}
                    className={props.touch ? "min-h-12" : undefined}
                    value={draft}
                    maxLength={GROUP_NAME_MAX_LENGTH}
                    placeholder={t("launcher.group.namePlaceholder")}
                    aria-label={t("launcher.group.namePlaceholder")}
                    onChange={event => setDraft(event.target.value)}
                    onBlur={() => props.onCommit(draft)}
                    onKeyDown={event => {
                        // While an IME is composing, the keys are its own: Enter confirms the
                        // candidate list, not the group name.
                        if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
                            return;
                        }
                        if (event.key === "Enter") {
                            event.preventDefault();
                            props.onCommit(draft);
                        } else if (event.key === "Escape") {
                            event.preventDefault();
                            event.stopPropagation();
                            props.onCancel();
                        }
                    }}
                />
            </div>
        );
    }

    if (props.touch && props.soleGroup && !named) {
        return <div style={props.style} />;
    }

    return (
        <div className="group/heading flex items-center gap-3" style={props.style}>
            <button
                type="button"
                onClick={props.onEdit}
                className={cn(
                    "nl-focus-ring flex min-w-0 cursor-default items-center rounded-md px-1 text-left text-fg transition-colors hover:bg-fill",
                    props.touch ? "h-12" : "h-7",
                    !named && props.soleGroup && "opacity-0 focus-visible:opacity-100 group-hover/heading:opacity-100 touch:opacity-100",
                )}
                data-tip={t("launcher.group.rename")}
            >
                <span className="nl-page-name block truncate">{named ? props.group.name : t("launcher.group.unnamed")}</span>
            </button>
            <span className="nl-page-meta shrink-0 text-fg-subtle">{props.group.tiles.length}</span>
            {props.part ? <span className="nl-page-meta shrink-0 text-fg-subtle">{props.part}</span> : null}
            <span className="h-px min-w-0 flex-1 bg-edge" />
            <button
                type="button"
                onClick={props.onMenu}
                className={cn(
                    "nl-focus-ring grid shrink-0 cursor-default place-items-center rounded-md text-fg-subtle transition-opacity hover:bg-fill hover:text-fg",
                    props.touch
                        ? "h-12 w-12"
                        : "h-7 w-7 opacity-0 focus-visible:opacity-100 group-hover/heading:opacity-100 touch:opacity-100",
                )}
                aria-label={t("launcher.group.actions")}
                data-tip={t("launcher.group.actions")}
            >
                <MoreHorizontal className="h-4 w-4" />
            </button>
        </div>
    );
}

/** Studio's welcome block: a heading, one line, and the action as a large square tile. */
function EmptyLibrary(props: { installing: boolean; dragAndDrop: boolean; onImport: () => void }) {
    return (
        <div className="flex h-full min-h-0 flex-col items-center justify-center gap-8 px-6 pb-10 text-center">
            <div>
                <h1 className={cn("m-0", TEXT.title)}>{t("launcher.empty.title")}</h1>
                <p className="m-0 mt-2 text-sm text-fg-muted">{t("launcher.empty.description")}</p>
            </div>
            <button
                type="button"
                onClick={props.onImport}
                disabled={props.installing}
                className="group flex w-28 cursor-default flex-col items-center gap-2 text-fg-muted hover:text-fg focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            >
                <span
                    className={cn(
                        "flex h-16 w-16 items-center justify-center rounded-md border border-edge bg-fill",
                        "transition-colors duration-150 group-hover:bg-fill-strong group-focus-visible:border-primary",
                    )}
                >
                    <Plus className="h-6 w-6" />
                </span>
                <span className="text-sm">{props.installing ? t("launcher.importing") : t("launcher.empty.action")}</span>
            </button>
            {props.dragAndDrop ? <p className="m-0 text-xs text-fg-subtle">{t("launcher.empty.dragHint")}</p> : null}
        </div>
    );
}
