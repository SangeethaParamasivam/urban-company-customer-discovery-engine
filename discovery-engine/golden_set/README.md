# Human golden-set annotation pack

This is a **blank annotation template**, not a completed golden set. It contains 20 real review records sampled from the committed 110-row legacy Evidence Log snapshot. The snapshot is strongly skewed toward negative/1-star feedback, so this is a practical pilot set, not a representative evaluation sample.

## Required procedure

1. Have one annotator label the `Human*` columns using only `ReviewText`, `Source`, and `Rating`. Do not show the AI output fields while labelling.
2. Use controlled values: `HumanSentiment` = Positive / Negative / Neutral / Mixed; `HumanRepeatSignal` = Positive explicit intention / Negative explicit non-return decision / Mixed / No explicit signal; `HumanQuoteExactness` = Exact / Not exact / Missing. Theme and subtheme should be concise labels grounded in the review.
3. Record uncertainty in `AnnotatorNotes`; do not infer actual 90-day booking behaviour from a review.
4. Only after human labels are locked, populate the `AI*AfterBlindLabeling` columns using outputs from the **same final workflow version**. Do not use legacy AI fields as if they came from the corrected final workflow.
5. Calculate agreement field-by-field (exact match for controlled labels; document normalization rules for theme/subtheme). Report the denominator and number of disagreements. One annotator is not inter-rater reliability; disclose that limitation.
6. Select 3–5 disagreements as failure examples and explain the human correction. Do not fabricate examples or agreement percentages.

## Important limitation

The final workflow has not been run on these 20 records in this package. No human labels, AI comparison labels, agreement rate, or human corrections are prefilled.
