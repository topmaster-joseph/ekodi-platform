"""Loopback-only UI verification. No real accounts, resident data or production requests."""
import json
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
proc = subprocess.Popen(["node", "scripts/guro-petition-browser-fixture.mjs"], cwd=ROOT,
                        stdout=subprocess.PIPE, text=True)
try:
    base = proc.stdout.readline().strip()
    assert base.startswith("http://127.0.0.1:"), "fixture did not start"
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        def context(token=None, width=390):
            ctx = browser.new_context(viewport={"width":width,"height":900}, locale="ko-KR")
            def safe_route(route):
                url = route.request.url
                if url.startswith(base + "/"):
                    route.continue_()
                elif url == "https://renzehysxirjilvdxacv.supabase.co/functions/v1/profile-api/me":
                    route.fulfill(status=200, content_type="application/json",
                                  headers={"access-control-allow-origin":base,
                                           "access-control-allow-headers":"authorization,apikey",
                                           "access-control-allow-methods":"GET, OPTIONS"},
                                  body=json.dumps({"profile":{"status":"active","display_name":"가상 회원"}}))
                else:
                    route.abort()
            ctx.route("**/*", safe_route)
            if token:
                ctx.add_init_script("localStorage.setItem('sb-renzehysxirjilvdxacv-auth-token',JSON.stringify({access_token:"+json.dumps(token)+",expires_at:Math.floor(Date.now()/1000)+3600}))")
            return ctx
        def draw(page):
            canvas = page.locator("#canvas")
            canvas.scroll_into_view_if_needed()
            box = canvas.bounding_box()
            assert box and box["width"] > 120
            page.mouse.move(box["x"]+20,box["y"]+30)
            page.mouse.down()
            page.mouse.move(box["x"]+100,box["y"]+95,steps=12)
            page.mouse.move(box["x"]+130,box["y"]+50,steps=6)
            page.mouse.up()
        def sign(page, name=None):
            page.locator("#t-sign").click()
            if name:
                page.locator("#name").fill(name)
            page.locator("#address").fill("합성 검증 주소")
            page.locator("#birth").fill("1990-01-01")
            page.locator("#phone").fill("010-1234-5678")
            page.locator("#petition-consent").check()
            page.locator("#privacy-consent").check()
            page.get_by_role("button",name="연명 제출하기").click()
            expect(page.locator("#status")).to_contain_text("직접 서명")
            draw(page)
            page.get_by_role("button",name="연명 제출하기").click()
            expect(page.locator("#status")).to_contain_text("연명이 접수되었습니다.",timeout=10000)
        for width in [320,390,768,1366,1440]:
            ctx=context(width=width)
            page=ctx.new_page()
            response=page.goto(base+"/guro")
            assert response.status == 200
            page.locator("#t-sign").click()
            expect(page.locator("#canvas")).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1"), f"overflow at {width}"
            ctx.close()
        guest=context()
        page=guest.new_page()
        page.goto(base+"/guro")
        sign(page,"가상 비회원")
        expect(page.locator("#claim-code")).to_contain_text("개인 확인코드")
        guest.close()
        member=context("member")
        page=member.new_page()
        page.goto(base+"/guro")
        page.locator("#t-sign").click()
        expect(page.locator("#name")).to_have_value("가상 회원",timeout=10000)
        sign(page)
        expect(page.locator("#claim-code")).to_contain_text("자동 연결")
        page.locator("#claim-link").click()
        expect(page.locator("#records")).to_contain_text("가상 회원")
        expect(page.locator("#records")).not_to_contain_text("가상 비회원")
        page.goto(base+"/guro")
        page.locator("#t-sign").click()
        page.locator("#reuse-own").click()
        expect(page.locator("#address")).to_have_value("합성 검증 주소")
        expect(page.locator("#birth")).to_have_value("1990-01-01")
        member.close()
        other=context("other")
        page=other.new_page()
        page.goto(base+"/guro/my")
        expect(page.locator("#records")).to_contain_text("연결된 작성 내역이 없습니다")
        page.goto(base+"/guro/manage")
        expect(page.locator("#status")).to_contain_text("관리자 권한이 없습니다")
        other.close()
        admin=context("admin",width=390)
        page=admin.new_page()
        page.goto(base+"/guro/manage")
        expect(page.locator("#rows tr")).to_have_count(2)
        expect(page.locator("#login")).to_have_text("관리자 계정 전환")
        page.locator("#rows tr").filter(has_text="가상 회원").locator(".pick").check()
        page.once("dialog",lambda d:d.accept())
        page.locator("#b-approve").click()
        expect(page.locator("#rows tr").filter(has_text="가상 회원")).to_contain_text("승인")
        expect(page.locator("#rows tr").first).to_contain_text("1")
        page.locator("#names").click()
        expect(page.locator("#print-now")).to_be_visible()
        frame=page.frame_locator("#print-frame")
        expect(frame.locator("table")).to_contain_text("합성 검증 주소")
        expect(frame.locator("table")).to_contain_text("연번")
        expect(frame.locator("table")).not_to_contain_text("가상 비회원")
        expect(frame.locator("svg polyline")).to_have_count(1)
        assert frame.locator("table").evaluate("(el)=>getComputedStyle(el).borderCollapse")=="collapse"
        page.locator("#roster").click()
        expect(frame.locator(".sheet")).to_have_count(1)
        expect(frame.locator(".sheet-no")).to_have_text("연번 1")
        expect(frame.locator(".sheet")).to_contain_text("합성 검증 주소")
        expect(frame.locator(".sheet svg polyline")).to_have_count(1)
        admin.close()
        browser.close()
        print("GURO_ISOLATED_BROWSER_OK: viewport, guest/member signature, ownership, admin review, print styles")
finally:
    proc.terminate()
    try:
        proc.wait(timeout=8)
    except subprocess.TimeoutExpired:
        proc.kill()
