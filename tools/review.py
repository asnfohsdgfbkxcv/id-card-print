"""Run with Python 3.10+. Browser mode requires Playwright and Edge or Chromium."""
from pathlib import Path
import re,argparse
a=argparse.ArgumentParser()
a.add_argument('--url')
a.add_argument('--expect')
a.add_argument('--out',type=Path)
a.add_argument('--channel',default='msedge')
args=a.parse_args()
root=Path(__file__).resolve().parents[1]
d=next(p for p in (root,root/'public',root/'app/static') if (p/'tokens.css').exists())
read=lambda p:p.read_text(encoding='utf8')
tokens=read(d/'tokens.css')
css=read(d/'nuc.css')
issues=[]
for block in re.findall(r'\{([^{}]*)\}',css):
 for rule in block.split(';'):
  if re.search(r'#[a-f0-9]{3,8}\b|(?:\d|\.)+(?:px|r?em|vh|vw)\b|(?:rgb|hsl)a?\(',rule.partition(':')[2],re.I):issues.append(rule.strip())
for name in set(re.findall(r'var\((--n-[\w-]+)',css)):
 if name+':' not in tokens:issues.append(name)
for w in (600,840,1200,1600):
 if f'{w}px' not in tokens:issues.append(str(w))
for f in (d/'index.html',d/'style.css'):
 if f.exists() and '/* NUC:start */' in read(f) and tokens+css not in read(f):issues.append('stale '+str(f))
if issues:raise SystemExit(issues)
print('Token checks passed',d)
if args.url:
 if not args.out or not args.expect:a.error('supply --out and --expect')
 from playwright.sync_api import sync_playwright
 args.out.mkdir(exist_ok=True,parents=True)
 with sync_playwright() as pw:
  b=pw.chromium.launch(channel=args.channel)
  p=b.new_page(locale='zh-CN')
  p.on('pageerror',lambda e:issues.append(str(e)))
  p.goto(args.url)
  p.locator(args.expect).first.wait_for()
  for w in [320,390,599,600,820,839,840,1199,1200,1440,1599,1600]:
   p.set_viewport_size(dict(width=w,height=960))
   p.wait_for_timeout(350)
   if p.evaluate('document.documentElement.scrollWidth>innerWidth+1'):issues.append(str(w))
   if not p.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--n-accent')"):issues.append('missing CSS')
   p.screenshot(path=args.out/f'{w}.png',full_page=True,animations='disabled')
  b.close()
 if issues:raise SystemExit(issues)
