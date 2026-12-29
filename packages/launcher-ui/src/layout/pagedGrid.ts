/** A design-pixel tile edge; the height is always the width at 16:9. */
const TILE_W = 480;
const TILE_H = 270;
/** The group heading above the tiles: 36 px of text, then a 16 px margin under it. */
const HEAD_TEXT_H = 36;
const HEAD_MARGIN = 16;
/** The padding between the page box and the tiles. */
const INSET = 8;

/** The desktop page: three columns by two rows, with a taller gap on short windows. */
const LANDSCAPE_COLUMNS = 3;
const LANDSCAPE_ROWS = 2;
const LANDSCAPE_GAP = 24;
const LANDSCAPE_GAP_SHORT = 40;
/** An area shorter than this holds a single row of tiles, so the tiles sit further apart. */
const SHORT_MAX_HEIGHT = 430;

/** The phone page: two columns, and whichever of four to six rows best matches the window. */
const PORTRAIT_COLUMNS = 2;
const PORTRAIT_GAP = 24;
const PHONE_PORTRAIT_ROWS = [4, 5, 6];
/** A portrait page never picks a row count that squeezes a tile below this width. */
const MIN_TILE_WIDTH = 150;

/** The smallest scale a page is drawn at, so a zero-sized or broken area cannot collapse it. */
const MIN_UNIT = 0.1;

/** A page's shape in design pixels, before the scale is known. */
interface PageSpec {
    columns: number;
    rows: number;
    gap: number;
}

/** One page measured against an area. */
interface PageFit {
    unit: number;
    headHeight: number;
    pageWidth: number;
    pageHeight: number;
}

export interface PagedGrid {
    /** Columns of tiles on a page. */
    columns: number;
    /** Whole rows of tiles that fit; a page never shows a partial row. */
    rows: number;
    /** Tile edge in px: the width it gets, and the height, which is always width * 9 / 16. */
    tileWidth: number;
    tileHeight: number;
    /** The page box in px. */
    pageWidth: number;
    pageHeight: number;
    /** The gap between tiles, and the padding between the page box and the tiles, in px. */
    gap: number;
    inset: number;
    /** The group heading's text row, and the margin under it, in px. */
    headHeight: number;
    headMargin: number;
    /** The scale factor applied to the design pixel values. */
    unit: number;
}

export interface PagedGridInput {
    /** The area the page box must fit inside, in px. */
    width: number;
    height: number;
    /** Landscape takes the middle 16:9 band of the area; portrait fills the width. */
    orientation: "landscape" | "portrait";
    /**
     * The row counts a portrait page may take, fewest first. A phone passes four to six; a desktop
     * window taller than it is wide passes three. Defaults to the phone's four to six.
     */
    portraitRows?: readonly number[] | undefined;
    /**
     * A floor for the group heading's text row, in px. A phone passes its 48px touch target, which
     * the design pixel row is far below once the page is scaled down to a phone's width.
     */
    minHeadHeight?: number | undefined;
}

/**
 * Scales one page to fit an area.
 *
 * The heading row is the one length that may not shrink with the page: when `minHeadHeight` is
 * above what the scale would give it, the row is held at that height and the scale is taken from
 * what is left of the area, so the page still fits.
 */
function fitPage(
    spec: PageSpec,
    bandWidth: number,
    bandHeight: number,
    minHeadHeight: number,
): PageFit {
    const designWidth = spec.columns * TILE_W + (spec.columns - 1) * spec.gap + 2 * INSET;
    /** Everything below the heading's text row: the margin, the rows, the gaps and the insets. */
    const bodyHeight = HEAD_MARGIN + spec.rows * TILE_H + (spec.rows - 1) * spec.gap + 2 * INSET;
    const byWidth = bandWidth / designWidth;
    const free = Math.min(byWidth, bandHeight / (HEAD_TEXT_H + bodyHeight));
    const held = minHeadHeight > 0 && HEAD_TEXT_H * free < minHeadHeight;
    const unit = held ? Math.min(byWidth, (bandHeight - minHeadHeight) / bodyHeight) : free;
    const scale = Number.isFinite(unit) ? Math.max(unit, MIN_UNIT) : MIN_UNIT;
    const headHeight = Math.max(HEAD_TEXT_H * scale, minHeadHeight);
    return {
        unit: scale,
        headHeight,
        pageWidth: designWidth * scale,
        pageHeight: headHeight + bodyHeight * scale,
    };
}

/**
 * The page of tiles that fits an area: a fixed three by two page on a landscape window, and two
 * columns of four to six rows on an upright phone.
 *
 * A landscape window shorter than `SHORT_MAX_HEIGHT` gets the wider gap and treats the whole area
 * as the band; a taller one takes the middle 16:9 band of the area and the desktop gap. A portrait
 * window fills its own area and takes the row count whose page ratio sits closest to the window
 * ratio, skipping any row count that would squeeze a tile below `MIN_TILE_WIDTH`; when every choice
 * is skipped it takes the fewest, which is the one that squeezes the tiles least.
 */
export function pagedGrid(input: PagedGridInput): PagedGrid {
    const minHeadHeight = input.minHeadHeight ?? 0;

    if (input.orientation === "landscape") {
        const short = input.height < SHORT_MAX_HEIGHT;
        const gap = short ? LANDSCAPE_GAP_SHORT : LANDSCAPE_GAP;
        const bandWidth = short ? input.width : Math.min(input.width, (input.height * 16) / 9);
        const bandHeight = short ? input.height : (bandWidth * 9) / 16;
        const spec = { columns: LANDSCAPE_COLUMNS, rows: LANDSCAPE_ROWS, gap };
        return describe(spec, fitPage(spec, bandWidth, bandHeight, minHeadHeight));
    }

    const bandWidth = input.width;
    const bandHeight = input.height;
    const bandRatio = bandWidth / bandHeight;
    const rowChoices = input.portraitRows ?? PHONE_PORTRAIT_ROWS;

    let rows = rowChoices[0] ?? PHONE_PORTRAIT_ROWS[0]!;
    let fit = fitPage({ columns: PORTRAIT_COLUMNS, rows, gap: PORTRAIT_GAP }, bandWidth, bandHeight, minHeadHeight);
    let closestDifference: number | undefined;
    for (const candidateRows of rowChoices) {
        const candidate = { columns: PORTRAIT_COLUMNS, rows: candidateRows, gap: PORTRAIT_GAP };
        const candidateFit = fitPage(candidate, bandWidth, bandHeight, minHeadHeight);
        if (candidateFit.unit * TILE_W < MIN_TILE_WIDTH) {
            continue;
        }
        const difference = Math.abs(candidateFit.pageWidth / candidateFit.pageHeight - bandRatio);
        if (closestDifference === undefined || difference < closestDifference) {
            rows = candidateRows;
            fit = candidateFit;
            closestDifference = difference;
        }
    }
    return describe({ columns: PORTRAIT_COLUMNS, rows, gap: PORTRAIT_GAP }, fit);
}

function describe(spec: PageSpec, fit: PageFit): PagedGrid {
    return {
        columns: spec.columns,
        rows: spec.rows,
        tileWidth: TILE_W * fit.unit,
        tileHeight: TILE_H * fit.unit,
        pageWidth: fit.pageWidth,
        pageHeight: fit.pageHeight,
        gap: spec.gap * fit.unit,
        inset: INSET * fit.unit,
        headHeight: fit.headHeight,
        headMargin: HEAD_MARGIN * fit.unit,
        unit: fit.unit,
    };
}
