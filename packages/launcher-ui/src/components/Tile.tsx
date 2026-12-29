import type { DragEvent, MouseEvent } from "react";
import { AlertTriangle, MoreVertical } from "lucide-react";
import type { LibraryGame } from "@narraleaf/player-launcher-protocol";
import { t } from "../i18n";
import { formatRelative } from "../format";
import { useTouchLayout } from "../layout/touch";
import { cn } from "../ui/cn";
import { GameArt } from "./GameArt";

export type DropSide = "before" | "after";

/**
 * One game on the library page: a 16:9 cover and nothing else.
 *
 * The tile is media, not chrome: the art fills it and the name sits on a dark scrim across its
 * lower edge, the same exception the old cards made for their cover art, so the colours do not
 * follow the theme. The page gives the tile its width through the grid, so every tile on a page is
 * the same size; the tile only draws the cover at that width and the lengths that hang off it.
 *
 * Hover, press and focus draw the accent round the tile's own edge; nothing moves or scales. A
 * running game gets a success hairline along the top edge. A click launches in the default mode; a
 * right click, a long press or the `⋮` button opens the menu. The tile is a drag source when the
 * page allows rearranging, and draws a drop bar on the side it reports.
 */
export function Tile(props: {
    game: LibraryGame;
    running: boolean;
    launchLabel: string;
    review: string | undefined;
    draggable: boolean;
    /**
     * The `⋮` button in the corner. Desktop leaves it to hover or right click; touch layouts always
     * show a 48px target, because there is no hover.
     */
    menuButton?: boolean;
    dragging: boolean;
    dropSide: DropSide | null;
    onLaunch: () => void;
    onMenu: (event: MouseEvent<HTMLElement>, anchored: boolean) => void;
    onDragStart?: (event: DragEvent<HTMLDivElement>) => void;
    onDragOver?: (event: DragEvent<HTMLDivElement>, side: DropSide) => void;
    onDragEnd?: () => void;
}) {
    const { game, running } = props;
    const touch = useTouchLayout();

    return (
        <div
            className={cn("group relative min-w-0", props.dragging && "opacity-40")}
            draggable={props.draggable}
            onDragStart={props.onDragStart}
            onDragOver={props.onDragOver ? event => {
                const rect = event.currentTarget.getBoundingClientRect();
                props.onDragOver?.(event, event.clientX < rect.left + rect.width / 2 ? "before" : "after");
            } : undefined}
            onDragEnd={props.onDragEnd}
            onContextMenu={event => {
                event.preventDefault();
                props.onMenu(event, false);
            }}
        >
            <button
                type="button"
                onClick={props.onLaunch}
                className={cn(
                    "nl-tile relative block w-full cursor-default overflow-hidden text-left",
                )}
                aria-label={[game.title, props.launchLabel, props.review].filter(Boolean).join(", ")}
                data-tip={props.launchLabel}
                data-tip-side="bottom"
            >
                <span className="relative block aspect-[16/9] w-full overflow-hidden">
                    <GameArt game={game} variant="cover" className="absolute inset-0" />
                    {running ? <span className="nl-tile-running absolute inset-x-0 top-0 z-[2]" aria-hidden /> : null}
                    <span className="nl-tile-name absolute inset-x-0 bottom-0 flex items-center text-white">
                        <span className="nl-tile-title min-w-0 flex-1 truncate">{game.title}</span>
                        <span className={cn("nl-tile-state shrink-0", running && "nl-tile-state-running")}>
                            {running ? t("launcher.tile.running") : formatRelative(game.lastPlayedAt)}
                        </span>
                    </span>
                </span>
                {props.review ? (
                    <span className="absolute left-1 top-1 rounded-sm bg-surface-raised p-1 text-warning"
                        data-tip={props.review}>
                        <AlertTriangle className="h-4 w-4" />
                    </span>
                ) : null}
                {game.saveHealth === "corrupt" ? (
                    <span
                        role="status"
                        className="nl-tile-notice absolute left-1.5 rounded-md bg-danger-solid px-1.5 py-0.5 text-2xs font-medium text-on-danger"
                    >
                        {t("launcher.tile.saveCorrupt")}
                    </span>
                ) : null}
                {running ? <span role="status" className="sr-only">{t("launcher.tile.running")}</span> : null}
            </button>

            {props.menuButton !== false ? (
                <button
                    type="button"
                    onClick={event => {
                        event.stopPropagation();
                        props.onMenu(event, true);
                    }}
                    className={cn(
                        "nl-focus-ring absolute z-10 grid h-12 w-12 cursor-default place-items-center rounded-md text-white transition-opacity",
                        touch
                            ? "right-0 top-0 opacity-100"
                            : "right-1 top-1 h-6 w-6 bg-black/40 hover:bg-black/60 hover:text-white pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100",
                    )}
                    data-tip={t("launcher.tile.moreActions")}
                    aria-label={t("launcher.tile.moreActions")}
                >
                    <span className={cn("grid place-items-center", touch && "h-8 w-8 rounded-full bg-black/45 backdrop-blur-sm")}>
                        <MoreVertical className={touch ? "h-4 w-4" : "h-3.5 w-3.5"} />
                    </span>
                </button>
            ) : null}

            {props.dropSide ? (
                <span
                    aria-hidden
                    className={cn(
                        "pointer-events-none absolute inset-y-1 w-0.5 rounded-full bg-primary",
                        props.dropSide === "before" ? "-left-[5px]" : "-right-[5px]",
                    )}
                />
            ) : null}
        </div>
    );
}
