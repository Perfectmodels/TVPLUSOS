"use client";

import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TextStyleKit } from "@tiptap/extension-text-style";
import { TextAlign } from "@tiptap/extension-text-align";
import { Image } from "@tiptap/extension-image";

type Props = {
  initialHtml: string;
  onChange: (html: string) => void;
  disabled?: boolean;
};

const fonts = [
  ["", "Police par défaut"],
  ["Arial", "Arial"],
  ["Georgia", "Georgia"],
  ["Times New Roman", "Times New Roman"],
  ["Verdana", "Verdana"],
  ["Tahoma", "Tahoma"],
  ["Trebuchet MS", "Trebuchet MS"],
] as const;

const sizes = [
  ["", "Taille par défaut"],
  ["12px", "12 px"],
  ["14px", "14 px"],
  ["16px", "16 px"],
  ["18px", "18 px"],
  ["20px", "20 px"],
  ["24px", "24 px"],
  ["28px", "28 px"],
  ["32px", "32 px"],
] as const;

const controls = "min-h-9 shrink-0 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-40";
const controlActive = "border-blue-300 bg-blue-50 text-blue-800";
const selectStyle = "min-h-9 max-w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600";

export function CmsRichTextEditor({ initialHtml, onChange, disabled = false }: Props) {
  // Keep the latest handler without recreating the document on every keystroke.
  const changeHandler = useRef(onChange);
  const [error, setError] = useState("");
  useEffect(() => { changeHandler.current = onChange; }, [onChange]);

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    content: initialHtml || "<p></p>",
    editable: !disabled,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      TextStyleKit,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      // Keep legacy in-article images when opening older CMS content.
      Image.configure({ allowBase64: false }),
    ],
    editorProps: {
      attributes: {
        class: "cms-rich-article-body",
        role: "textbox",
        "aria-label": "Corps de l'article, éditeur visuel",
        "aria-multiline": "true",
        spellcheck: "true",
      },
    },
    onUpdate: ({ editor: changed }) => {
      changeHandler.current(changed.getHTML());
    },
  }, []);

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [editor, disabled]);

  const state = useEditorState({
    editor,
    selector: ({ editor: active }) => ({
      bold: active?.isActive("bold") ?? false,
      italic: active?.isActive("italic") ?? false,
      underline: active?.isActive("underline") ?? false,
      bulletList: active?.isActive("bulletList") ?? false,
      orderedList: active?.isActive("orderedList") ?? false,
      blockquote: active?.isActive("blockquote") ?? false,
      heading2: active?.isActive("heading", { level: 2 }) ?? false,
      heading3: active?.isActive("heading", { level: 3 }) ?? false,
      canUndo: active?.can().undo() ?? false,
      canRedo: active?.can().redo() ?? false,
      currentFont: active?.getAttributes("textStyle").fontFamily as string | undefined,
      currentSize: active?.getAttributes("textStyle").fontSize as string | undefined,
      currentColor: active?.getAttributes("textStyle").color as string | undefined,
    }),
  });

  const addLink = () => {
    if (!editor) return;
    const existing = String(editor.getAttributes("link").href ?? "");
    const submitted = window.prompt("Adresse du lien (https://…)", existing || "https://");
    if (submitted === null) return;
    if (!submitted.trim()) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      setError("");
      return;
    }
    let url: URL;
    try {
      url = new URL(submitted.trim());
      if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) throw new Error();
    } catch {
      setError("Adresse invalide : utiliser un lien HTTPS ou HTTP.");
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({
      href: url.toString(),
      target: "_blank",
      rel: "noopener noreferrer",
    }).run();
    setError("");
  };

  const format = state?.heading2 ? "h2" : state?.heading3 ? "h3" : "paragraph";
  const btn = (label: string, action: () => void, active = false, title?: string, isDisabled = false) =>
    <button
      type="button"
      key={label}
      title={title ?? label}
      aria-label={title ?? label}
      aria-pressed={active}
      onClick={action}
      disabled={!editor || disabled || isDisabled}
      className={controls + (active ? " " + controlActive : "")}
    >{label}</button>;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-3" role="toolbar" aria-label="Mise en forme du contenu">
        <label className="sr-only" htmlFor="cms-text-block">Style du paragraphe</label>
        <select
          id="cms-text-block"
          aria-label="Style du paragraphe"
          value={format}
          disabled={!editor || disabled}
          className={selectStyle}
          onChange={(e) => {
            if (!editor) return;
            const block = e.target.value;
            if (block === "h2") editor.chain().focus().setHeading({ level: 2 }).run();
            else if (block === "h3") editor.chain().focus().setHeading({ level: 3 }).run();
            else editor.chain().focus().setParagraph().run();
          }}
        >
          <option value="paragraph">Paragraphe</option>
          <option value="h2">Titre H2</option>
          <option value="h3">Sous-titre H3</option>
        </select>
        <label className="sr-only" htmlFor="cms-text-font">Police</label>
        <select
          id="cms-text-font"
          aria-label="Police"
          className={selectStyle}
          value={fonts.some(([font]) => font === state?.currentFont) ? state?.currentFont ?? "" : ""}
          disabled={!editor || disabled}
          onChange={(e) => {
            if (!editor) return;
            if (e.target.value) editor.chain().focus().setFontFamily(e.target.value).run();
            else editor.chain().focus().unsetFontFamily().run();
          }}
        >
          {fonts.map(([value, label]) => <option key={label} value={value}>{label}</option>)}
        </select>
        <label className="sr-only" htmlFor="cms-text-size">Taille de police</label>
        <select
          id="cms-text-size"
          aria-label="Taille de police"
          className={selectStyle}
          value={sizes.some(([size]) => size === state?.currentSize) ? state?.currentSize ?? "" : ""}
          disabled={!editor || disabled}
          onChange={(e) => {
            if (!editor) return;
            if (e.target.value) editor.chain().focus().setFontSize(e.target.value).run();
            else editor.chain().focus().unsetFontSize().run();
          }}
        >
          {sizes.map(([value, label]) => <option key={label} value={value}>{label}</option>)}
        </select>
        <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" aria-hidden="true" />
        {btn("B", () => editor?.chain().focus().toggleBold().run(), state?.bold, "Gras")}
        {btn("I", () => editor?.chain().focus().toggleItalic().run(), state?.italic, "Italique")}
        {btn("U", () => editor?.chain().focus().toggleUnderline().run(), state?.underline, "Souligné")}
        <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700" title="Couleur du texte">
          Couleur
          <input
            type="color"
            aria-label="Choisir la couleur du texte sélectionné"
            className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
            disabled={!editor || disabled}
            value={typeof state?.currentColor === "string" && /^#[0-9a-fA-F]{6}$/.test(state.currentColor) ? state.currentColor : "#182C48"}
            onChange={(e) => editor?.chain().focus().setColor(e.target.value).run()}
          />
        </label>
        {btn("Réinitialiser", () => editor?.chain().focus().unsetColor().unsetFontFamily().unsetFontSize().run(), false, "Retirer les couleurs et polices du texte sélectionné")}
        <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" aria-hidden="true" />
        {btn("• Liste", () => editor?.chain().focus().toggleBulletList().run(), state?.bulletList, "Liste à puces")}
        {btn("1. Liste", () => editor?.chain().focus().toggleOrderedList().run(), state?.orderedList, "Liste numérotée")}
        {btn("Citation", () => editor?.chain().focus().toggleBlockquote().run(), state?.blockquote)}
        {btn("Lien", addLink, editor?.isActive("link") ?? false, "Ajouter ou modifier un lien")}
        <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" aria-hidden="true" />
        {btn("Gauche", () => editor?.chain().focus().setTextAlign("left").run(), editor?.isActive({ textAlign: "left" }), "Aligner à gauche")}
        {btn("Centre", () => editor?.chain().focus().setTextAlign("center").run(), editor?.isActive({ textAlign: "center" }), "Centrer le texte")}
        {btn("Droite", () => editor?.chain().focus().setTextAlign("right").run(), editor?.isActive({ textAlign: "right" }), "Aligner à droite")}
        <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" aria-hidden="true" />
        {btn("↶", () => editor?.chain().focus().undo().run(), false, "Annuler la dernière modification", !state?.canUndo)}
        {btn("↷", () => editor?.chain().focus().redo().run(), false, "Rétablir la dernière modification", !state?.canRedo)}
      </div>
      <div className="px-4 py-4 sm:px-6 sm:py-6">
        {editor ? (
          <EditorContent editor={editor} />
        ) : (
          <p role="status" className="min-h-[340px] text-sm text-slate-400">Chargement de l’éditeur visuel…</p>
        )}
      </div>
      <div className="border-t border-slate-100 bg-slate-50 px-4 py-2 text-xs text-slate-500">
        Sélectionnez du texte pour le mettre en forme. Appuyez sur Entrée pour créer un nouveau paragraphe.
      </div>
      {error && <p role="alert" className="border-t border-red-100 bg-red-50 px-4 py-2 text-xs text-red-700">{error}</p>}
    </div>
  );
}
