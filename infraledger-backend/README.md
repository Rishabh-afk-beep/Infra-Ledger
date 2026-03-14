# InfraLedger Backend (V1)

FastAPI backend scaffold aligned with InfraLedger TRD v1.0.

## Run locally

1. Create a virtual environment and install dependencies:
   - `python -m venv .venv`
   - `.venv\\Scripts\\activate`
   - `pip install -r requirements.txt`
2. Copy `.env.example` to `.env` and fill secrets.
3. Start API:
   - `uvicorn app.main:app --reload --port 8000`

## API docs

- Swagger UI: `/docs`
- OpenAPI JSON: `/openapi.json`

## Implemented modules

- Auth token verification + RBAC dependencies
- Project create/list/get/patch routes
- Fund release + transaction listing routes
- Proof upload + listing routes
- AI analysis + dashboard + review routes
- MongoDB connection lifecycle and collection accessors

## Notes

- Blockchain and IPFS clients are scaffolded and currently use safe placeholders for local development.
- Monetary fields are modeled as integer paise for precision.

## Phase 2 integration switches

- Set `PINATA_ENABLED=true` to upload proof files to Pinata IPFS.
- Set `BLOCKCHAIN_ENABLED=true` to send signed smart contract transactions.
- Keep both as `false` for local mock mode.

## Required integration env values

- `PINATA_API_KEY`
- `PINATA_SECRET_API_KEY`
- `POLYGON_AMOY_RPC_URL`
- `DEPLOYER_PRIVATE_KEY`
- `CONTRACT_ADDRESS`
- `CONTRACT_ABI_JSON`
