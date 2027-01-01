/// <reference types="bun" />

import { expect, spyOn, test } from "bun:test"
import { main } from "../src/index"

test('prints "Hello, world!"', () => {
  using log = spyOn(console, "log").mockImplementation(() => undefined)

  main()

  expect(log).toHaveBeenCalledOnce()
  expect(log).toHaveBeenCalledWith("Hello, world!")
})
