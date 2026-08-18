# ETH Staking via Figment (Safe Wallet) - Workflow

Based on the provided video recordings and screenshots, here is the step-by-step workflow for staking ETH using the Figment app within a Safe multisig wallet. 

## Step-by-Step Procedure

### 1. Client Phase
*   **Step 1: Instruction:** The client provides a verbal instruction to stake a specific amount of ETH.

### 2. EXX ML Team Phase (Maker)
*   **Step 2: Authentication:** The Maker (e.g., wallet `0x124b...`) logs into the Safe Wallet (app.safe.global) and connects their wallet (e.g., MetaMask).
*   **Step 3: Access Figment:** The Maker navigates to the **Apps** section and opens the **Figment** application. They may need to sign a message to verify ownership.
*   **Step 4: Initiate Stake:** The Maker clicks **Stake ETH** and selects the Validator Location (e.g., Ireland).
*   **Step 5: Propose Transaction:** The Maker confirms the deposit amount (e.g., 294.232 ETH), adds the note *"as instructed"* (or *"as client instructed verbally"*), and signs the transaction to provide the first signature (1/2).

### 3. System Phase (Safe Wallet)
*   **Step 6: Queued:** The transaction is successfully added to the Safe Wallet queue, pending approval from a second signer.

### 4. EXX ML Team Phase (Checker)
*   **Step 7: Review:** The Checker (e.g., wallet `0xF6C2...`) logs into the Safe Wallet and reviews the pending transaction in the queue.
*   **Step 8: Execute:** The Checker provides the second signature (2/2) and executes the transaction.

### 5. System Phase (Confirmation & Verification)
*   **Step 9: Figment Confirmation:** The Figment app confirms that the ETH has been safely staked (e.g., displaying an activation period of ~41 days).
*   **Step 10: On-Chain Verification:** The transaction is finalized and can be verified via Etherscan under **Internal Transactions** (showing the deposit to the Figment contract).

---

## Workflow Diagram

Below is the cross-functional flowchart representing the process, formatted similarly to your provided example.

```mermaid
flowchart LR
    %% Define custom styles
    classDef default fill:#ffffff,stroke:#333,stroke-width:1px,color:#333
    classDef startEnd fill:#ffffff,stroke:#333,stroke-width:1px,shape:ellipse

    subgraph Client ["Client"]
        direction LR
        Start(((Start))):::startEnd --> A[Review client's formal<br/>instruction to stake ETH]
    end

    subgraph Back_End_System ["Back End System"]
        direction LR
        D[Transaction added to<br/>Safe queue]
        F[Figment confirms ETH<br/>safely staked]
        G[Verify internal transaction<br/>on Etherscan]
    end

    subgraph EXX_ML_Team ["EXX ML team"]
        direction LR
        B[Maker: Access Safe Wallet,<br/>open Figment App]
        C[Maker: Initiate Stake ETH,<br/>add note, sign 1/2]
        E[Checker: Review queued<br/>transaction, sign 2/2 & execute]
    end

    %% Flow logic mapping between swimlanes
    A --> B
    B --> C
    C --> D
    D --> E
    E --> F
    F --> G
```
