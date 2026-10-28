"""Mini calendar navigation regressions: python3 src/prd03/calendar/miniCalendarCheck.py."""
import asyncio
import re
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from playwright.async_api import async_playwright, expect


async def main():
    screenshots = Path("/tmp/browser/mini-calendar")
    screenshots.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)
        page = await browser.new_page(viewport={"width": 1280, "height": 1800})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        base = "http://localhost:8080"

        async def home():
            await page.goto(base, wait_until="networkidle")
            await page.wait_for_timeout(650)
            return page.locator("section").filter(has=page.get_by_role("link", name="Open full calendar", exact=True))

        async def default_month():
            await expect(page.get_by_role("heading", name="September 2026", exact=True)).to_be_visible()
            assert urlsplit(page.url).path == "/calendar" and not urlsplit(page.url).query, page.url
            await expect(page.get_by_text("Sun", exact=True)).to_be_visible()
            await expect(page.get_by_role("dialog")).to_have_count(0)
            assert await page.get_by_role("textbox", name="Search events").input_value() == ""

        async def selected_day():
            await expect(page.get_by_role("heading", name="Wednesday, September 2, 2026", exact=True)).to_be_visible()
            query = parse_qs(urlsplit(page.url).query)
            assert query["view"] == ["day"] and query["date"] == ["2026-09-02"], page.url

        # Re-enter from a previously selected day/filter, then use the header.
        await page.goto(base + "/calendar?view=day&date=2026-10-15&q=Mortgage&sources=context", wait_until="networkidle")
        await page.wait_for_timeout(650)
        await page.get_by_role("link", name="Home", exact=True).click()
        await page.wait_for_url(base + "/")
        header = page.get_by_role("link", name="Open full calendar", exact=True)
        await header.click()
        await default_month()
        await page.screenshot(path=str(screenshots / "default-month.png"))
        print("PASS: Header clears stale date, filters and selected day; opens default Month")

        mini = await home()
        await mini.get_by_role("button", name="Previous month", exact=True).click()
        await expect(mini.get_by_role("link", name="Open full calendar", exact=True)).to_have_text("August 2026")
        assert page.url == base + "/", page.url
        await mini.get_by_role("button", name="Next month", exact=True).click()
        await mini.get_by_role("button", name="Next month", exact=True).click()
        await expect(mini.get_by_role("link", name="Open full calendar", exact=True)).to_have_text("October 2026")
        assert page.url == base + "/", page.url
        await mini.screenshot(path=str(screenshots / "arrows-home-only.png"))
        await mini.get_by_role("link", name="Open full calendar", exact=True).click()
        await default_month()
        print("PASS: Arrows change only Home's month; header still opens the current demo month")

        mini = await home()
        await mini.get_by_role("button", name="2", exact=True).first.click()
        await expect(page.get_by_role("dialog")).to_be_visible()
        await page.get_by_role("button", name="Open in Calendar →", exact=True).click()
        await selected_day()
        print("PASS: Existing day dialog and day navigation remain intact")

        mini = await home()
        await page.get_by_role("button", name="Austin Central Office", exact=True).click()
        await page.get_by_role("menuitem").filter(has_text="Dallas North Office").click()
        header = mini.get_by_role("link", name="Open full calendar", exact=True)
        # Tab onto the link from its sibling month arrow, then activate with Enter.
        await mini.get_by_role("button", name="Previous month", exact=True).focus()
        await page.keyboard.press("Tab")
        await expect(header).to_be_focused()
        await mini.screenshot(path=str(screenshots / "header-keyboard-focus.png"))
        await page.keyboard.press("Enter")
        await default_month()
        print("PASS: Accessible header link works by keyboard after a dropdown change")

        # Isolated browser-only fixture guarantees an overflow day without changing app seed data.
        await home()
        await page.evaluate("""() => {
            const key = 'bos.prd03.data';
            const data = JSON.parse(localStorage.getItem(key));
            const personal = data.events.find(e => e.isPersonal && e.startAt.startsWith('2026-09-02'));
            if (!personal) throw new Error('Missing personal event fixture');
            for (let i = 0; i < 5; i++) data.events.push({ ...personal,
                id: `mini-overflow-${i}`, title: `Mini overflow ${i}`, recurrence: null,
                startAt: '2026-09-02T18:00:00.000Z', endAt: '2026-09-02T18:30:00.000Z'
            });
            localStorage.setItem(key, JSON.stringify(data));
        }""")
        mini = await home()
        await mini.get_by_role("button", name="2", exact=True).first.click()
        more = page.get_by_role("dialog").get_by_role("link", name=re.compile(r"\+\d+ more"))
        await expect(more).to_be_visible()
        await more.click()
        await selected_day()
        print("PASS: +N more still opens the selected day")
        assert not errors, errors
        print("PASS: No page errors")
        await browser.close()


asyncio.run(main())