"use client";

import { createContext, useContext } from "react";

/** Which device the apps are drawn in on a large screen: a phone, or a tablet in landscape. */
export type Device = "phone" | "tablet";

export const DeviceContext = createContext<Device>("phone");

/** The device the current app is drawn in, for parts that lay out differently on a tablet. */
export const useFrameDevice = () => useContext(DeviceContext);
