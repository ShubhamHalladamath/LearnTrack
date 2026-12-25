import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';

// Ensure Monaco runs entirely from local bundled assets with zero CDN calls
self.MonacoEnvironment = {
  getWorker() {
    return new editorWorker();
  },
};

export const VINTAGE_MONACO_LIGHT = 'learntrack-vintage';
export const VINTAGE_MONACO_DARK = 'learntrack-amoled-green';
export const VINTAGE_MONACO_THEME = VINTAGE_MONACO_LIGHT;

monaco.editor.defineTheme(VINTAGE_MONACO_LIGHT, {
  base: 'vs',
  inherit: false,
  rules: [
    { token: '', foreground: '2E4E35', background: 'FAF0D7' },
    { token: 'keyword', foreground: '1F4E37', fontStyle: 'bold' },
    { token: 'keyword.md', foreground: '1F4E37', fontStyle: 'bold' },
    { token: 'strong', foreground: '243F2C', fontStyle: 'bold' },
    { token: 'emphasis', foreground: '31543C', fontStyle: 'italic' },
    { token: 'string', foreground: '486B38' },
    { token: 'string.link.md', foreground: '3D6E47', fontStyle: 'underline' },
    { token: 'variable.source.md', foreground: '2C523B' },
    { token: 'comment', foreground: '6F826C', fontStyle: 'italic' },
    { token: 'number', foreground: '7A4A2E' },
    { token: 'delimiter', foreground: '6B7F67' },
    { token: 'tag', foreground: '2B523A' },
    { token: 'attribute.name', foreground: '48734C' },
    { token: 'attribute.value', foreground: '5A6F3A' },
  ],
  colors: {
    'editor.background': '#FAF0D7',
    'editor.foreground': '#2E4E35',
    'editorCursor.foreground': '#31543C',
    'editor.lineHighlightBackground': '#F2E5C6',
    'editor.lineHighlightBorder': '#E5D9B8',
    'editor.selectionBackground': '#D5D8CF',
    'editor.inactiveSelectionBackground': '#E2E4DC',
    'editorLineNumber.foreground': '#80927D',
    'editorLineNumber.activeForeground': '#31543C',
    'editorIndentGuide.background': '#E2D8BC',
    'editorIndentGuide.activeBackground': '#C6CCB3',
    'editorGutter.background': '#FAF0D7',
    'editorWidget.background': '#FFF3D5',
    'editorWidget.border': '#C6CCB3',
    'editorSuggestWidget.background': '#FFF3D5',
    'editorSuggestWidget.border': '#C6CCB3',
    'editorSuggestWidget.selectedBackground': '#D5D8CF',
    'editorSuggestWidget.highlightForeground': '#31543C',
    'scrollbarSlider.background': '#C6CCB399',
    'scrollbarSlider.hoverBackground': '#A5AE92CC',
    'scrollbarSlider.activeBackground': '#7E8E72DD',
    'editorBracketMatch.background': '#D5D8CF88',
    'editorBracketMatch.border': '#48734C',
    'focusBorder': '#48734C66',
  },
});

// Neutral charcoal + emerald theme matching the dark palette (#181818 / #202020 / #141414 / #009532 / #E3E3E3)
monaco.editor.defineTheme(VINTAGE_MONACO_DARK, {
  base: 'vs-dark',
  inherit: false,
  rules: [
    { token: '', foreground: 'E3E3E3', background: '141414' },
    { token: 'keyword', foreground: '33C463', fontStyle: 'bold' },
    { token: 'keyword.md', foreground: '33C463', fontStyle: 'bold' },
    { token: 'strong', foreground: 'F0F0F0', fontStyle: 'bold' },
    { token: 'emphasis', foreground: 'D6D6D6', fontStyle: 'italic' },
    { token: 'string', foreground: '7FCA98' },
    { token: 'string.link.md', foreground: '25C15A', fontStyle: 'underline' },
    { token: 'variable.source.md', foreground: 'D6D6D6' },
    { token: 'comment', foreground: '818589', fontStyle: 'italic' },
    { token: 'number', foreground: 'D9B87A' },
    { token: 'delimiter', foreground: '8E9296' },
    { token: 'tag', foreground: '33C463' },
    { token: 'attribute.name', foreground: '6CC4B2' },
    { token: 'attribute.value', foreground: '7FCA98' },
  ],
  colors: {
    'editor.background': '#141414',
    'editor.foreground': '#E3E3E3',
    'editorCursor.foreground': '#009532',
    'editor.lineHighlightBackground': '#202020',
    'editor.lineHighlightBorder': '#2B2B2B',
    'editor.selectionBackground': '#2F3D33',
    'editor.inactiveSelectionBackground': '#262B28',
    'editorLineNumber.foreground': '#6A6E72',
    'editorLineNumber.activeForeground': '#009532',
    'editorIndentGuide.background': '#262626',
    'editorIndentGuide.activeBackground': '#383838',
    'editorGutter.background': '#141414',
    'editorWidget.background': '#202020',
    'editorWidget.border': '#383838',
    'editorSuggestWidget.background': '#202020',
    'editorSuggestWidget.border': '#383838',
    'editorSuggestWidget.selectedBackground': '#2B2B2B',
    'editorSuggestWidget.highlightForeground': '#33C463',
    'scrollbarSlider.background': '#383838AA',
    'scrollbarSlider.hoverBackground': '#505050CC',
    'scrollbarSlider.activeBackground': '#009532AA',
    'editorBracketMatch.background': '#2B2B2B',
    'editorBracketMatch.border': '#009532',
    'focusBorder': '#00953288',
  },
});

loader.config({ monaco });

export { monaco };
