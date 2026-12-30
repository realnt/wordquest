from pathlib import Path
root=Path(__file__).resolve().parents[1]
for p in ["index.html","unit.html","content.js","synthetic-b.js","quest.js","quest.css","site.css","site-shell.js","site-version.js","speech.js","speech.css"]+[f"unit{i}.html" for i in range(1,7)]:
 assert (root/p).is_file(),f"Missing: {p}"
assert not (root/"unit1-data.js").exists(),"unit1-data.js must be removed after content unification"
for i in range(1,7):
 html=(root/f"unit{i}.html").read_text(encoding="utf8")
 assert 'speech.js' in html and 'speech.css' in html,f"Missing speech assets: Unit {i}"
 assert 'unit1-data.js' not in html,f"unit1-data.js still referenced: Unit {i}"
for p in ["quest.js"]:
 data=(root/p).read_text(encoding="utf8")
 assert 'speak-word' in data and 'speak-sentence' in data,f"Missing controls: {p}"
assert "semester_v1" in (root/"site-shell.js").read_text()
assert "wordquest_speech_accent_v1" in (root/"speech.js").read_text(encoding="utf8")
assert "speech-accent-control" in (root/"speech.css").read_text(encoding="utf8")
assert "wordquest_speech_speed_v1" in (root/"speech.js").read_text(encoding="utf8")
assert "speech-speed-range" in (root/"speech.css").read_text(encoding="utf8")
assert "wordquest_speech_voice_v1" in (root/"speech.js").read_text(encoding="utf8")
assert "speech-voice-select" in (root/"speech.js").read_text(encoding="utf8")
assert "Automatic</option>" not in (root/"speech.js").read_text(encoding="utf8")
assert "background-image:linear-gradient" in (root/"speech.css").read_text(encoding="utf8")
for page in ["index.html","unit.html"]+[f"unit{i}.html" for i in range(1,7)]:
 assert 'site-version.js' in (root/page).read_text(encoding="utf8"),f"No version script on {page}"
assert "const VERSION='1.6.0'" in (root/"site-version.js").read_text(encoding="utf8")
speech=(root/"speech.js").read_text(encoding="utf8")
assert "speech-settings-trigger" in speech and "speech-settings-confirm" in speech
assert "new MutationObserver(ensureControl)" in speech
for i in range(1,7):
 html=(root/f"unit{i}.html").read_text(encoding="utf8")
 assert 'site.css' in html and 'site-shell.js' in html,f"Missing shared layout: Unit {i}"
 assert '<style' not in html and '<script>' not in html,f"Embedded code: Unit {i}"
 assert 'quest.js' in html and 'quest.css' in html,f"Wrong engine/styles on Unit {i}"
 assert 'unit1.js' not in html and 'unit1.css' not in html,f"Old Unit 1 engine still loaded"
assert 'site-shell.js' in (root/"index.html").read_text(encoding="utf8")
assert 'unit1-data.js' not in (root/"index.html").read_text(encoding="utf8")
assert 'wordquest_g7u1_v1' in (root/"site-shell.js").read_text(encoding="utf8")
assert 'wordquest_g7u' in (root/"site-shell.js").read_text(encoding="utf8")
assert 'shell.bookUnitKey(' in (root/"quest.js").read_text(encoding="utf8")
assert 'WordQuestUnit1' not in (root/"quest.js").read_text(encoding="utf8")
for name in ["playwright.config.js", "tests/browser/wordquest.spec.js", "tests/check_content.js"]:
 assert (root/name).is_file(),f"Missing regression test: {name}"
assert "practice:true" in (root/"quest.js").read_text(encoding="utf8")
print("Word Quest v1.6.0 static checks passed")

for name in ["review.html","review.css","review-app.js","review-data.js","review-nav.js",
             "review-core.js","review-scheduler.js","review-memory.js",
             "vendor/ts-fsrs-5.4.2.umd.js","tests/browser/review.spec.js"]:
 assert (root/name).is_file(),f"Missing review component: {name}"
review=(root/"review.html").read_text(encoding="utf8")
for name in ["review-app.js","review-data.js","review-nav.js","review-scheduler.js",
             "review-memory.js","review-core.js","content.js"]:
 assert f'src="{name}"' in review,f"Review page missing: {name}"
assert 'unit1-data.js' not in review,"review.html must not load unit1-data.js"
for unit in range(1,7):
 html=(root/f"unit{unit}.html").read_text(encoding="utf8")
 assert 'review-memory.js' in html and 'review-nav.js' in html
assert 'review-nav.js' in (root/"index.html").read_text(encoding="utf8")
