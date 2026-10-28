"""Browser regression checks: python3 src/prd03/calendar/navigationCheck.py."""
import asyncio
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
from playwright.async_api import async_playwright, expect


async def main():
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)
        page = await browser.new_page(viewport={"width": 1280, "height": 1800})
        failures = []
        page.on("pageerror", lambda error: failures.append(str(error)))
        base = "http://localhost:8080"

        async def settled():
            await page.wait_for_timeout(650)

        async def default_month(path):
            await settled()
            assert urlsplit(page.url).path == path, page.url
            assert not parse_qs(urlsplit(page.url).query), page.url
            assert await page.get_by_role("heading", name="September 2026", exact=True).count() == 1
            assert await page.get_by_role("dialog").count() == 0
            # Month's seven-day grid, not a selected single day or week.
            await expect(page.get_by_text("Sun", exact=True)).to_have_count(1)
            assert await page.get_by_role("textbox", name="Search events").input_value() == ""

        await page.goto(base, wait_until="networkidle")
        await page.get_by_role("button", name="Austin Central Office", exact=True).click()
        await page.get_by_role("menuitem").filter(has_text="Dallas North Office").click()
        await settled()
        assert urlsplit(page.url).path == "/" and not urlsplit(page.url).query
        await page.get_by_role("link", name="Calendar", exact=True).click()
        await default_month("/calendar")
        assert await page.get_by_role("link", name="My Calendar", exact=True).is_visible()
        print("PASS: Home dropdown then parent opens the default full Month")

        for view in ["week", "day", "agenda"]:
            await page.get_by_text(view, exact=True).click()
            await settled()
            assert parse_qs(urlsplit(page.url).query)["view"] == [view]
            await page.get_by_role("link", name="Home", exact=True).click()
            await page.get_by_role("link", name="My Calendar", exact=True).click()
            await default_month("/calendar")
        print("PASS: Sidebar re-entry clears Week, Day and Agenda")

        await page.goto(base + "/calendar?view=day&date=2026-09-09&q=Mortgage&sources=context", wait_until="networkidle")
        await page.get_by_role("link", name="My Calendar", exact=True).click()
        await default_month("/calendar")
        await page.get_by_role("button", name="Collapse Calendar", exact=True).click()
        await settled()
        await page.get_by_role("link", name="Calendar", exact=True).click(position={"x": 30, "y": 15})
        await default_month("/calendar")
        await expect(page.get_by_role("link", name="Events & Training", exact=True)).to_be_visible()
        print("PASS: Same-page nav clears stale date/filters; parent expands submenu")

        await page.goto(base + "/calendar/events?view=week&date=2026-10-15&q=Training&rsvp=going", wait_until="networkidle")
        await page.get_by_role("link", name="Events & Training", exact=True).click()
        await default_month("/calendar/events")
        print("PASS: Events & Training sidebar entry resets its state")

        await page.goto(base, wait_until="networkidle")
        mini = page.locator("section").filter(has=page.get_by_text("September 2026", exact=True))
        await mini.get_by_role("button", name="2", exact=True).first.click()
        await page.get_by_role("button", name="Open in Calendar →", exact=True).click()
        await settled()
        query = parse_qs(urlsplit(page.url).query)
        assert query["view"] == ["day"] and query["date"] == ["2026-09-02"]
        assert await page.get_by_role("heading", name="Wednesday, September 2, 2026", exact=True).count() == 1
        print("PASS: Home mini-calendar deliberate day link remains intact")

        await page.goto(base + "/calendar?view=day&date=2026-09-02&sources=personal", wait_until="networkidle")
        await settled()
        assert await page.get_by_role("heading", name="Wednesday, September 2, 2026", exact=True).count() == 1
        await page.get_by_text("Listing appointment", exact=True).click()
        await page.get_by_role("link", name="Open full page", exact=True).click()
        await settled()
        await page.get_by_role("link", name="Back", exact=True).click()
        await settled()
        query = parse_qs(urlsplit(page.url).query)
        assert query["view"] == ["day"] and query["date"] == ["2026-09-02"] and query["sources"] == ["personal"]
        print("PASS: Explicit deep links and event return preserve originating state")

        screenshots = Path("/tmp/browser/calendar-nav")
        screenshots.mkdir(parents=True, exist_ok=True)
        await page.get_by_role("link", name="Calendar", exact=True).click()
        await default_month("/calendar")
        await page.screenshot(path=str(screenshots / "default-month.png"))
        assert not failures, failures
        print("PASS: No page errors")
        await browser.close()


asyncio.run(main())