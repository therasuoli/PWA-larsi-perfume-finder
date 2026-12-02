#!/bin/bash
# Visual check for Larsi Perfume Finder v8.3 — screenshots in light + dark themes at mobile width.
set -e
AB="agent-browser"
mkdir -p /tmp/render
rm -f /tmp/render/*.png

$AB set viewport 390 844
$AB open "http://127.0.0.1:8099/index.html"
$AB wait 3500
# dismiss onboarding overlay if present
$AB eval "var o=document.getElementById('onboard'); if(o){o.hidden=true; o.remove();}" >/dev/null
$AB wait 2000

# --- FIND view (discovery grid) ---
$AB eval "document.querySelector('[data-go=\"find\"]').click()" >/dev/null
$AB wait 1800
$AB eval "document.documentElement.dataset.theme='light'" >/dev/null
$AB wait 700
$AB screenshot /tmp/render/find-light.png
$AB eval "document.documentElement.dataset.theme='dark'" >/dev/null
$AB wait 700
$AB screenshot /tmp/render/find-dark.png

# --- IDENTIFY view (two upload buttons) ---
$AB eval "document.querySelector('[data-go=\"identify\"]').click()" >/dev/null
$AB wait 700
$AB eval "document.documentElement.dataset.theme='light'" >/dev/null
$AB wait 400
$AB screenshot /tmp/render/identify-light.png
$AB eval "document.documentElement.dataset.theme='dark'" >/dev/null
$AB wait 400
$AB screenshot /tmp/render/identify-dark.png

# --- DETAIL sheet (close button + similar strip) ---
$AB eval "document.querySelector('[data-go=\"find\"]').click()" >/dev/null
$AB wait 1200
$AB eval "var c=document.querySelector('#grid .card .open'); if(c){c.click();}" >/dev/null
$AB wait 1800
$AB eval "document.documentElement.dataset.theme='light'" >/dev/null
$AB wait 500
$AB screenshot /tmp/render/sheet-light.png
$AB eval "document.documentElement.dataset.theme='dark'" >/dev/null
$AB wait 500
$AB screenshot /tmp/render/sheet-dark.png

$AB close
echo "=== screenshots saved ==="
ls -la /tmp/render/
