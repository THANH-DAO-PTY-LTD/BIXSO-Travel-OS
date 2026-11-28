# Contributing

Use a GitHub issue for feedback or a bug. Include a fictional trip, the commands you ran, the result you expected and what happened. For a change to who may do what, describe the real situation it reflects.

1. Clone the repo and create a branch with `git switch -c fix/short-description`.
2. Run `npm test` and `npm run demo`.
3. Add a test that captures the behaviour, make the smallest change, and run `npm test` again.
4. Open a PR with the linked issue, a short description and your test result. The maintainer checks the change and CI before merging.

Changes that share a traveller's live location, let a traveller join before the host has answered, or publish a trip without a title need an issue first.

Submit only material you have the right to contribute. Contributions to this repository are provided under its [MIT license](LICENSE).
