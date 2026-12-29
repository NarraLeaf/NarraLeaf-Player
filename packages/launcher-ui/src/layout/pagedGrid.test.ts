import { describe, expect, it } from "vitest";
import { pagedGrid } from "./pagedGrid";

describe("pagedGrid", () => {
    it("gives a short landscape window the wider gap and fills the height", () => {
        const { columns, rows, tileHeight } = pagedGrid({
            width: 844,
            height: 306,
            orientation: "landscape",
        });
        expect(columns).toBe(3);
        expect(rows).toBe(2);
        expect(tileHeight).toBeGreaterThan(100);
    });

    it("keeps the desktop gap on a tall landscape window", () => {
        const { columns, rows } = pagedGrid({ width: 1180, height: 716, orientation: "landscape" });
        expect(columns).toBe(3);
        expect(rows).toBe(2);
    });

    it("never shows a partial row", () => {
        for (const orientation of ["landscape", "portrait"] as const) {
            const { columns, rows } = pagedGrid({ width: 844, height: 306, orientation });
            expect(Number.isInteger(rows * columns)).toBe(true);
            expect(rows).toBeGreaterThanOrEqual(2);
        }
    });

    it("picks the portrait row count closest to the window ratio", () => {
        const { columns, rows } = pagedGrid({ width: 390, height: 684, orientation: "portrait" });
        expect(columns).toBe(2);
        expect(rows).toBe(6);
    });

    it("picks fewer portrait rows on a shorter window", () => {
        const { rows } = pagedGrid({ width: 360, height: 512, orientation: "portrait" });
        expect(rows).toBe(5);
    });

    it("keeps portrait tiles at least the minimum width", () => {
        const { tileWidth } = pagedGrid({ width: 390, height: 684, orientation: "portrait" });
        expect(tileWidth).toBeGreaterThanOrEqual(150);
    });

    it("keeps every tile the same size on a page", () => {
        const { tileWidth, tileHeight } = pagedGrid({
            width: 390,
            height: 684,
            orientation: "portrait",
        });
        expect(tileHeight).toBeCloseTo((tileWidth * 9) / 16);
    });

    it("survives a zero-sized area", () => {
        const { unit } = pagedGrid({ width: 0, height: 0, orientation: "portrait" });
        expect(unit).toBeGreaterThanOrEqual(0.1);
    });

    it("takes the row counts it is given for a portrait page", () => {
        const { columns, rows } = pagedGrid({
            width: 800,
            height: 1200,
            orientation: "portrait",
            portraitRows: [3],
        });
        expect(columns).toBe(2);
        expect(rows).toBe(3);
    });

    it("holds the heading at the height it is told is the floor", () => {
        const { headHeight, pageHeight } = pagedGrid({
            width: 390,
            height: 684,
            orientation: "portrait",
            minHeadHeight: 48,
        });
        expect(headHeight).toBe(48);
        expect(pageHeight).toBeLessThanOrEqual(684);
    });

    it("keeps the page inside the area it was given", () => {
        for (const orientation of ["landscape", "portrait"] as const) {
            for (const [width, height] of [[1440, 900], [390, 844], [844, 390], [1024, 768]] as const) {
                const page = pagedGrid({ width, height, orientation, minHeadHeight: orientation === "portrait" ? 48 : 0 });
                expect(page.pageWidth).toBeLessThanOrEqual(width + 0.001);
                expect(page.pageHeight).toBeLessThanOrEqual(height + 0.001);
            }
        }
    });

    it("accounts for every length a page is made of", () => {
        const page = pagedGrid({ width: 1180, height: 716, orientation: "landscape" });
        expect(page.pageWidth).toBeCloseTo(
            page.columns * page.tileWidth + (page.columns - 1) * page.gap + 2 * page.inset,
        );
        expect(page.pageHeight).toBeCloseTo(
            page.headHeight + page.headMargin + page.rows * page.tileHeight + (page.rows - 1) * page.gap + 2 * page.inset,
        );
    });
});
