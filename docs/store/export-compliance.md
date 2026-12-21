# Export compliance

| Question | Answer |
|---|---|
| Does the app use encryption beyond what the operating system provides? | No |
| Own or third-party encryption algorithms | None used by the app (it makes no network request besides its own assets) |

Apple: answer "None of the algorithms mentioned above", or set `ITSAppUsesNonExemptEncryption` to `false` in
`ios/App/App/Info.plist` (V2-M19 S4) so that the question is not asked for every build.
