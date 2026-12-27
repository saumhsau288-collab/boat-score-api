# AXIS6 restoration of historical payout selection conditions

Run 52058852682 success, job 160966928794, artifact 17955512371; head 18e0ba2650f3da35be2beff2f774cf853c225615. All 2792 payout-joined races linked to original saved morning app score (2684 through Dec25 + 108 Dec26); not a substitution of official ability for app score. Models eligible only with ability/ST: 2235 historical + 108 new day. Previous fixed 4000 marginal model and expanding any-hit fit unchanged. Restored historical feature definitions: 3/4 absolute score share difference 6–8%, 2/3 difference 8–10%, their narrow subranges, outer top-two, 1 boat rank >=4, 5/6 gap 8–10%, top3 score spread <5. Old full main exclusion, earlier forecast orders, and time-order/day caps not restored; this is fusion with current model, not replay of original strategy. Payout probability fit on prior scored races, venue variant also uses prior venue labels. No current payoff/results in ranking, no production deployment.

Exploratory Dec16–25 and Dec26 (already viewed in previous research) results:
|selector|daily limit|Dec16–25 matched|overall hits|>=4000 hits|return %|ex-largest %|Dec26 return %|
|---|---:|---:|---:|---:|---:|---:|---:|
|fit only|10|100|44|9|165.85|132.17|73.40|
|fit only|15|150|57|11|128.3|105.9|136.20|
|fit only|20|200|75|14|114.96|98.12|107.35|
|old mandatory gate|10|100|39|6|105.39|83.37|60.70|
|old mandatory gate|20|199|61|9|81.19|70.12|44.45|
|old outer mandatory gate|10|87|21|2|40.47|34.62|13.125 (8 races)|
|old payout only|10|100|26|8|112.50|92.38|17.50|
|fit x old payout|10|100|42|9|122.69|100.67|53.60|
|fit x old payout|20|200|78|14|122.90|106.06|67.50|
|fit x old payout with venue|20|200|78|14|124.75|107.91|67.50|

Old payout-only at 10/day found 45 actual high payouts versus 34 fit-only, but 26 overall hits versus 44; high payout prevalence does not imply predictable order. The new fixed forecast is not demonstrably compatible with old mandatory filter alone. Soft combination at 20/day improved exploratory return and payout concentration but Dec26 worsened. Maintain frozen comparison; no promotion. To determine whether old conditions are still valuable with their own forecast method, separately generate original historic order algorithms on matched race inputs and compare on identical dates; avoid conflating selection and prediction. Historical feature timing and non-independent evaluation limitations remain.
