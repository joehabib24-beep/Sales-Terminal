/**
 * Design handoff modules expect React on window (browser Babel prototype).
 */
import * as React from "react";
import * as ReactDOM from "react-dom/client";

window.React = React;
window.ReactDOM = ReactDOM;
