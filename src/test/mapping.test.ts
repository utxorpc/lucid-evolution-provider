import assert from "node:assert";
import { describe, it } from "node:test";
import { cardano } from "@utxorpc/spec";
import { U5C } from "../u5c.js";

const bytes = (hex: string) => new Uint8Array(Buffer.from(hex, "hex"));
const int = (value: bigint) =>
  new cardano.BigInt({ bigInt: { case: "int", value } });

const policy = "ab".repeat(28);
const address = "60" + "11".repeat(28);

const utxo = {
  txoRef: { hash: bytes("22".repeat(32)), index: 1 },
  parsedValued: new cardano.TxOutput({
    address: bytes(address),
    coin: int(5_000_000n),
    assets: [
      {
        policyId: bytes(policy),
        assets: [
          { name: bytes("01"), quantity: { case: "outputCoin", value: int(7n) } },
          {
            name: bytes(""),
            quantity: {
              case: "outputCoin",
              // 2^63 does not fit in the int case.
              value: new cardano.BigInt({
                bigInt: { case: "bigUInt", value: bytes("8000000000000000") },
              }),
            },
          },
        ],
      },
    ],
  }),
};

/** A provider whose query client is replaced, so no node is needed. */
const providerWith = (queryClient: object) => {
  const provider = new U5C({ url: "http://localhost:1" });
  Object.assign(provider, { queryClient });
  return provider;
};

describe("spec 0.19 mapping, no node needed", () => {
  it("reads BigInt amounts", async () => {
    const provider = providerWith({ readUtxosByOutputRef: async () => [utxo] });
    const [result] = await provider.getUtxosByOutRef([
      { txHash: "22".repeat(32), outputIndex: 1 },
    ]);
    assert.deepStrictEqual(result.assets, {
      lovelace: 5_000_000n,
      [policy + "01"]: 7n,
      [policy]: 2n ** 63n,
    });
  });

  it("queries a unit by policy id and asset name", async () => {
    const calls: unknown[][] = [];
    const provider = providerWith({
      searchUtxosByAsset: async (...args: unknown[]) => {
        calls.push(args);
        return [utxo];
      },
    });
    await provider.getUtxoByUnit(policy + "01");
    await provider.getUtxoByUnit(policy);
    assert.deepStrictEqual(calls, [
      [bytes(policy), bytes("01")],
      [bytes(policy), undefined],
    ]);
  });
});
