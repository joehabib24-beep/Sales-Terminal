/**
 * Design handoff modules expect React on window (browser Babel prototype).
 */
import * as React from "react";
import { createPortal } from "react-dom";
import * as ReactDOM from "react-dom/client";

window.React = React;
window.ReactDOM = { ...ReactDOM, createPortal };
