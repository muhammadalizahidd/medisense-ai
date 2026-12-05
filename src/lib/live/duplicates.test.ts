import { describe, expect, it } from "vitest";
import { identityMatchReasons, type IdentityProbe } from "./duplicates";

const probe: IdentityProbe = {
  firstName: "Sam",
  lastName: "Example",
  dateOfBirth: "1980-03-14",
  email: "Sam.Example@example.test",
  phone: "0400 111 222",
};

describe("identityMatchReasons", () => {
  it("matches on email, phone digits, and name with date of birth", () => {
    expect(
      identityMatchReasons(probe, {
        name: "sam example",
        email: "sam.example@example.test",
        phone: "0400111222",
        dateOfBirth: "1980-03-14",
      }),
    ).toEqual(["same email", "same phone", "same name and date of birth"]);
  });

  it("falls back to surname and date of birth", () => {
    expect(
      identityMatchReasons(probe, {
        name: "Samuel Example",
        email: "",
        phone: null,
        dateOfBirth: "1980-03-14",
      }),
    ).toEqual(["same surname and date of birth"]);
  });

  it("never matches on a missing date of birth or a short phone", () => {
    const blank = { ...probe, dateOfBirth: "", email: "", phone: "1234" };
    expect(
      identityMatchReasons(blank, {
        name: "Sam Example",
        email: "",
        phone: "1234",
        dateOfBirth: null,
      }),
    ).toEqual([]);
  });
});
