---
name: save-work
description: Save the current work - review changes, commit with a clear message, and push to the working branch. Use when the user says save, שמור, commit, push, or finishes a task.
---

# שמירת עבודה

1. `git status` ו-`git diff --stat` — הצג למשתמש בשורה-שתיים מה השתנה.
2. אם יש קבצים שנראים רגישים (`.env`, מפתחות, סיסמאות) — אל תכניס אותם, והזהר.
3. קבצים גדולים מ-50MB — שאל לפני הוספה.
4. `git add` לקבצים הרלוונטיים בלבד (לא `git add -A` בעיוורון).
5. commit עם הודעה באנגלית: שורה ראשונה קצרה בגוף ציווי ("Add ...", "Fix ...").
6. `git push -u origin <הענף הנוכחי>`. אם נכשל בגלל רשת — נסה שוב עד 4 פעמים.
7. סכם בעברית: מה נשמר ולאיזה ענף.
