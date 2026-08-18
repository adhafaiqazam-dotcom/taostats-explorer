# ALKN Process Flow - Standard Operating Procedure (SOP)

This document outlines the step-by-step procedure for processing ALKN conversion and fiat withdrawal requests, including the exact email wording templates to be used for internal and external communications.

---

## Step 1: Client Initiates Request
* **Action:** The client sends an email formally requesting a withdrawal of funds to their bank account. The email must include the beneficiary details, the amount, and the reason for the transfer (e.g., funding preliminary and ongoing expenses).
* **Actor:** Client

## Step 2: Compliance Approval & Client Confirmation
* **Action:** EXN Operations confirms internal Compliance approval for the third-party withdrawal. Operations then emails the client to confirm the conversion rate, commission fee, and the target bank details.
* **Actor:** EXN Operations
* **Email Template (To Client):**
  ```text
  Hi [Client Name]

  Compliance has approved the third party withdrawal.
  You currently have a balance of [Current Balance] USDT. As you previously indicated your intention to trade, we will now convert [Amount to Convert] USDT collateral into USD to facilitate your requested transaction.

  Per our prior discussion, please note that the commission fee for this intermediation service will be [Fee, e.g., 35 BPS].
  Additionally, please confirm if your whitelisted bank account below can process the resulting USD wire, as you ticked EUR on the latest whitelisting form:

  Beneficiary: [Beneficiary Name]
  Beneficiary Address: [Beneficiary Address]
  Bank: [Bank Name]
  Bank Address: [Bank Address]
  IBAN: [IBAN]
  SWIFT/BIC: [SWIFT Code]
  Correspondent Bank BIC: [Correspondent BIC]

  To maintain compliance with our execution standards and ensure clear authorization, please reply directly to this email if you agree to the conversion, the stated fee structure, and the bank details. Once we receive your confirmation, we will proceed with execution.

  If you have any questions or require further details, please let us know.

  Best regards,
  [Your Name]
  EXN Operations Team
  ```

## Step 3: Client Confirms & Conversion Executed
* **Action:** The client replies "I agree you can proceed" or similar confirmation. EXN Operations executes the conversion and notifies the client of the captured mid-price.
* **Actor:** EXN Operations
* **Email Template (To Client):**
  ```text
  Hi [Client Name],

  Thank you for your confirmation, conversion completed, and mid price captured at [Captured Mid-Price]

  We are currently proceeding with the settlement and will send over the withdrawal form once it is ready. We expect this to be completed tomorrow. Please also note that we will send out the statement with your updated balance tomorrow.

  As a separate note, as the conversions are being carried out in smaller tranches than originally anticipated, the fee for this conversion will be mid-market rate + [Fee] bps to account for operational costs.

  Best regards,
  [Your Name]
  ```

## Step 4: Internal Request for Liquidity Transfer (If Applicable)
* **Action:** Operations requests internal management approval to move the converted funds from the liquidity provider (e.g., SMPL) to the EXN corporate bank account (e.g., Maybank).
* **Actor:** EXN Operations
* **Email Template (Internal to Management):**
  ```text
  Hi [Management Names],

  Please approve a wire transfer of [Amount] USD from [Source, e.g., Straits Millennium (SMPL)] to our [Target Bank, e.g., Maybank] account.

  This withdrawal relates to the [Description, e.g., Third USDT to USD conversion for ALKN], which has been successfully executed. The client's formal request and our compliance team's approval have both been secured for this transaction.

  The supporting documentation has been attached for your review.

  Best regards,
  [Your Name]
  ```

## Step 5: Fiat Settlement & Issuing Withdrawal Form
* **Action:** Once the USD is fully settled in the EXN corporate bank account, Operations sends the consolidated Fiat Withdrawal Form to the client for their signature.
* **Actor:** EXN Operations
* **Email Template (To Client):**
  ```text
  Dear [Client Name],

  The USD has settled, and we will be withdrawing to:

  Beneficiary: [Beneficiary Name]
  Beneficiary Address: [Beneficiary Address]
  Bank: [Bank Name]
  Bank Address: [Bank Address]
  IBAN: [IBAN]
  SWIFT/BIC: [SWIFT Code]
  Correspondent Bank BIC: [Correspondent BIC]

  Please find the withdrawal form attached. We will be calling you on your [Country/Region] number for a callback verification once the form is signed.

  Regards,
  [Your Name]
  ```

## Step 6: Internal Bank Portal Authorization
* **Action:** The client returns the signed withdrawal form. Operations then seeks internal management approval on the corporate banking portal to release the wire transfer to the client.
* **Actor:** EXN Operations / Finance
* **Email Template (Internal to Management):**
  ```text
  Hi [Management Names],

  Seeking your approval on EXN’s [Bank Name, e.g., Maybank] portal to authorise a USD transfer in relation to a Fiat withdrawal request raised by [Client Entity].

  Attached signed withdrawal form and wire details FYR -

  Beneficiary: [Beneficiary Name]
  Beneficiary Address: [Beneficiary Address]
  Bank: [Bank Name]
  Bank Address: [Bank Address]
  IBAN: [IBAN]
  SWIFT/BIC: [SWIFT Code]
  Correspondent Bank BIC: [Correspondent BIC]

  The supporting documentation is attached.
  
  Thanks.
  ```
  *(Management replies to confirm approval on the portal).*

## Step 7: Payment Release Notification
* **Action:** Operations releases the payment on the banking portal and immediately informs the client.
* **Actor:** EXN Operations
* **Email Template (To Client):**
  ```text
  Dear [Client Name],

  We released the payment with today's value date and will monitor it once we are back in the office tomorrow.

  Thank you.

  Regards,
  [Your Name]
  ```

## Step 8: Final Confirmation with SWIFT
* **Action:** Once the funds have successfully arrived at the client's bank, Operations sends the final confirmation along with the SWIFT GPI message as proof.
* **Actor:** EXN Operations
* **Email Template (To Client):**
  ```text
  Dear [Client Name],

  We have confirmed that the funds successfully transferred to [Client Bank Name] as instructed.

  Please find the attached SWIFT message to help locate and apply the funds at [Client Bank Name].

  Regards,
  [Your Name]
  ```
