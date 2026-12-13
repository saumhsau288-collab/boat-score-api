# AXIS6 research sequence: payout tendency, order prediction, selection

User direction 2026-12-13: first investigate characteristics of payouts >=3000, then develop and verify ten-order predictions suited to that tendency, then assess selection of races suited to the fixed prediction method; separately select races suited to main ten predictions. Keep main10 and upset10 endpoints separate; 20-ticket hit only a separate display marker. No changes to application, production, saved predictions or frozen selection.

## Reanalysis
Sources job151064493095 legacy 568 Nov26–29 and jobs150888396081/150889578896 strict 1095 Dec3–12. Three cohorts 568/712/383. O=legacy top three contains >=2 boats numbered 4–6 and excludes boat1. T=outer exhibition course minimum at least .03s faster than inner minimum, as logged; predeadline availability not fully authenticated for all rows; retrospective only. n/high3000:
| condition | legacy | early | late |
|---|---|---|---|
| all |568/257|712/299|383/143|
| O |156/98|194/94|66/38|
| not O |412/159|518/205|317/105|
| T |73/34|115/68|68/36|
| not T |225/97|514/196|273/93|
| O and T |20/15|32/20|16/10|
| O and not T |57/36|136/63|43/24|
| T and not O |53/19|83/48|52/26|
| neither (T known) |168/61|378/133|230/69|

## Order prediction diagnostic
Legacy 288 train Nov26–27, 280 test Nov28–29, no random split. Transform actual top3 boat numbers into ranks within legacy score order. Learn ten most frequent rank triples on all training rows, high>=3000 training rows (137), and low<3000 training rows (151); ties broken by global training count then lexicographic. All test / high test120 / low test160 hits: general 82/13/69, high 73/14/59, low 59/13/46. High target conditional subgroup uses outcome only for retrospective assessment, not prediction features. No meaningful improvement, not G2 or prospective evaluation. No coefficients or selection adopted. Legacy cohort contains different evidence levels and is not authenticated morning_08. All previously explored data; no independent validation. Do not use actual payout to choose live prediction mode.

## Main selection baseline
Actual frozen G2 main-category main10 hits Dec11 12/19, Dec12 11/15, combined23/34; upset category upset10 3/19 and2/17; chaos category upset10 4/20 and2/16. Source job150875733273. Existing frozen selected-only sample not representative of all races. Separate legacy proxy: score leader boat1 wins 40/61 early and44/57 late; other leader 122/227 and109/223. Within boat1 leader, gap>=5 wins27/41 and28/35, gap>=10 wins21/32 and22/28; nested small samples, no clear extra gain across dates. This is first place only, not main10 accuracy.

## Next research contract
1. Verify feature timestamps and missingness; examine high payout actual first/second/third separately, boat position, national/local strength, motor, exhibition/average ST, venue. Grade unavailable; do not impute zero.
2. Fixed ten-order candidates evaluated for exact triple coverage on later dates; retain baseline G2 main/upset ten; do not optimize on test date. Actual finish/payout only labels. Evaluate all eligible races and high payout conditional subgroup separately.
3. Freeze prediction method first; selection predicts joint events (high payout AND ten-order hit) or separately high payout and exact hit. Compare coverage, selection size, selected main/upset 10 hit and high payout, payout/stake only on verified records. Avoid selection based on post-race information; compare same races and dates. Main selection target actual main10 hit, not boat1 win alone. Use forward holdout and venue sensitivity. No 20-ticket hit substitution. Existing data limitations: no all-race G2 per-ticket settlement rows in current logs, no grade or full timing proof; acquire authorized archived records before testing. No deployment.
