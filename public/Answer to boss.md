# How to explain the 0 Balance Reward:

*   **The Action:** The client unstaked their entire SN11 position on July 1st.
*   **The Math:** When they unstaked, they withdrew their original balance *plus* 38.56 in rewards they had earned up to that exact moment.
*   **The Accounting Quirk:** The system records this full withdrawal immediately. Because the rewards haven't been officially "credited" yet, the SN11 balance temporarily drops to negative (-38.56).
*   **The Reconciliation:** At the end of the month (July 31st), the system officially credits the 38.56 as "Rewards". 
*   **The Result:** This end-of-month credit perfectly zeroes out the negative balance. The reward line isn't "new" money; it just balances the books for the yield the client already took on July 1st.

---

### What else I noticed from the data:

Looking at the broader dataset, here are a few other interesting patterns and insights about this client's activity:

1. **Unstaking Subnets returns TAO:** 
   When the client unstaked SN11, they didn't receive SN11 tokens back; the system automatically converted it and deposited TAO ("Unstake TAO Return"). The ~67.5k SN11 was converted into roughly 540 TAO.

2. **Immediate Cash-Out to Hot Wallet:** 
   Two days after unstaking (July 3rd), the client transferred almost all of their liquid TAO (856.00) out to a "Hot Wallet". This shows they were liquidating their position to move the funds elsewhere.

3. **Staking Fees are Batched Mid-Month:** 
   On July 13th, a "Staking Fee" was deducted across every single active subnet. **Notably, SN11 avoided this fee** because it was unstaked on the 1st. 

4. **Rewards are Batched End-of-Month:** 
   Every single subnet received its "Rewards" deposit on the exact same day (July 31st). This confirms your reporting system relies on a batch end-of-month reconciliation process for yield, rather than showing daily accruals.

5. **The Client is Bullish on SN71:** 
   While they liquidated SN11, they made two brand new deposits into SN71 mid-month (July 21st) totaling 7,776.00 tokens. They are still actively managing and adding to their other staking positions.
