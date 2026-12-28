# Coinflip

**Your new prompt scored five points higher. Is it better, or did you get lucky?**

![Coinflip](docs/screenshot.png)

Paste pass/fail results for two prompts and get a verdict: ship, don't ship, or not proven. Everything runs in the browser, and your results never leave it.

## What it catches

- **Luck.** Only examples where the two prompts disagree carry evidence. Coinflip runs an exact McNemar test on those, and lets you toss the coins yourself to see what chance looks like.
- **Trying lots of prompts.** Test ten useless prompts at the usual 5% threshold and there's a 40% chance one looks like a winner. Coinflip corrects for the number you tried.
- **An unreliable LLM judge.** A judge that makes mistakes hides part of any real lift. Give it a small hand-graded set and Coinflip corrects the size of the lift, and widens the range to reflect doubt about the judge.
- **Too few examples.** When a result isn't proven, it estimates how many examples would settle it (80% power).

## Use it as a CI gate

```sh
node src/cli.ts results.csv --tries 3
```

Exits 0 only if prompt B is a proven improvement. The CSV needs one row per example, with columns `a` and `b` holding `1`/`0`, `true`/`false` or `pass`/`fail`. Needs Node 22.18 or later.

## Checked by simulation

The tests don't only compare against known values. They run thousands of simulated evals to confirm that:

- for two identical prompts, "B scored higher" fires more than 40% of the time, and the test under 5%
- the suggested sample size gives roughly 80% power
- judge correction recovers a lift that was planted in the data

## Assumptions

Examples are independent, results are pass/fail, and the judge makes the same mistakes on both prompts. If a judge favors one prompt's style, this correction won't fix it. The sample results are invented.

## Run it

```sh
npm install
npm run dev
npm test
```
