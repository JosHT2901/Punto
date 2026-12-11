<!DOCTYPE html>
<html class=" h-vh-100 w-vw-100">

<head>
    <link rel="stylesheet" href="../../css/core/core.css">
    <link rel="stylesheet" href="../../css/main.css">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
    <link
        rel="stylesheet"
        href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css"
        integrity="sha512-..."
        crossorigin="anonymous"
        referrerpolicy="no-referrer" />
    <link rel="stylesheet" href="https://cdn.fluenticon.com/icon.min.css" />
    <link
        rel="stylesheet"
        type="text/css"
        href="https://cdn.jsdelivr.net/npm/@phosphor-icons/web@2.1.1/src/regular/style.css" />
    <link
        rel="stylesheet"
        type="text/css"
        href="https://cdn.jsdelivr.net/npm/@phosphor-icons/web@2.1.1/src/fill/style.css" />
    <link
        rel="stylesheet"
        type="text/css"
        href="https://cdn.jsdelivr.net/npm/@phosphor-icons/web@2.1.1/src/bold/style.css" />
    <link
        rel="stylesheet"
        href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css"
        integrity="sha512-..."
        crossorigin="anonymous"
        referrerpolicy="no-referrer" />
    <style>
        .gc-rich-editor:empty::before {
            content: attr(data-placeholder);
            color: #9ca3af;
            pointer-events: none;
        }

        .span-separador {
            width: 1px;
            background: var(--gray-400);
            margin: 0 3px;
        }

        .min-width-70 {
            min-width: 70px
        }

        .max-height-100 {
            max-height: 100px;
        }
    </style>
</head>

<body>
    <aside class=" position-fixed bg-whites" style="right: 24px; bottom:0px; width: min(660px, calc(100vw - 24px));">
        <div class="w-p-100 gap-2 p-3 flex justify-between items-center bg-gray-800 rounded-t-8">
            <div class="flex items-center gap-1 fw-600 text-white">
                <span>Nuevo mensaje</span>
            </div>
            <div class="flex gap-1 items-center">
                <a class="btn btn-option w-30 h-30 rounded-md flex-center position-relative cursor-pointer text-white">
                    <i class="fs-8 vf-ic_fluent_caret_down_24_filled"></i>
                </a>
                <a class="btn btn-option w-30 h-30 rounded-md flex-center position-relative cursor-pointer text-white">
                    <i class="fs-8 vf-ic_fluent_arrow_expand_24_filled"></i>
                </a>
                <a class="btn btn-option w-30 h-30 rounded-md flex-center position-relative cursor-pointer text-white">
                    <i class="fs-8 ph ph-x"></i>
                </a>
            </div>
        </div>
        <form class="flex flex-column min-h-0 bg-white p-2">
            <div class="flex items-center gap-2 p-2 border-b-1 border-default">
                <label class="fw-600 fs-3 min-width-70" for="">Para</label>
                <input type="text" class="h-30 border-0">
                <div class="flex gap-1 fs-3 fw-600">
                    <a class="btn-option btn p-1 flex justify-center items-center">
                        <span>CC</span>
                    </a>
                    <a class="btn-option btn p-1 flex justify-center items-center">
                        <span>CCo</span>
                    </a>
                    <a class="btn-option btn p-1 flex justify-center items-center">
                        <span>Resp.</span>
                    </a>
                    <a class="btn-option btn p-1 flex justify-center items-center">
                        <i class="vf-ic_fluent_book_contacts_24_filled fs-7"></i>
                    </a>
                </div>
            </div>
            <div class="flex items-center gap-2 p-2 border-b-1 border-default">
                <label class="fw-600 fs-3 min-width-70" for="">Asunto</label>
                <input type="text" class="h-30 border-0">
            </div>
            <div class="position-relative flex-1 flex min-h-200 p-3 overflow-auto">
                <div class="w-p-100 h-p-100 gc-rich-editor" style="outline: none; min-height:160px" contenteditable="true" data-placeholder="Redactar correo..."></div>
            </div>
            <div class="w-p-100 max-height-100 overflow-auto p-3">
                <div class="rounded-8 bg-gray-200 p-2 flex gap-2 flex justify-between items-center">
                    <div class="fw-600 fs-3">
                        <span>HETJ0001293GA.cer</span>
                    </div>
                    <div class="flex justify-center items-center gap-3">
                        <span class="fw-600 fs-3 text-brand">2 GB</span>
                        <a class="btn w-20 h-20 btn-ghost p-1 rounded-md flex-center cursor-pointer">
                            <i class="ph ph-x fs-3"></i>
                        </a>
                    </div>
                </div>
            </div>
            <div class="flex gap-2 justify-between items-center">
                <div class="flex gap-2px bg-gray-200 rounded-16 px-2 py-1">
                    <a class="btn h-20 btn-ghost rounded-md flex-center rounded-8 py-3 px-1">
                        <span class="fw-600 fs-3">Sans serif</span>
                        <i class="vf-ic_fluent_caret_down_24_filled fs-5"></i>
                    </a>
                    <span class="span-separador"></span>
                    <a class="btn h-20 btn-ghost rounded-md flex-center rounded-8 py-3 px-1">
                        <i class="ph ph-text-aa fs-5"></i>
                        <i class="vf-ic_fluent_caret_down_24_filled fs-5"></i>
                    </a>
                    <span class="span-separador"></span>
                    <a class="btn w-20 h-20 btn-ghost rounded-md flex-center rounded-3xl p-3">
                        <i class="vf-ic_fluent_text_bold_24_filled fs-5"></i>
                    </a>
                    <a class="btn w-20 h-20 btn-ghost rounded-md flex-center rounded-3xl p-3">
                        <i class="vf-ic_fluent_text_italic_24_filled fs-5"></i>
                    </a>
                    <a class="btn w-20 h-20 btn-ghost rounded-md flex-center rounded-3xl p-3">
                        <i class="vf-ic_fluent_text_underline_24_filled fs-5"></i>
                    </a>
                    <a class="btn h-20 btn-ghost rounded-md flex-center rounded-8 py-3 px-1">
                        <i class="vf-ic_fluent_text_color_24_filled fs-5"></i>
                        <i class="vf-ic_fluent_caret_down_24_filled fs-5"></i>
                    </a>
                    <span class="span-separador"></span>
                    <a class="btn h-20 btn-ghost rounded-md flex-center rounded-8 py-3 px-1">
                        <i class="vf-ic_fluent_text_align_left_24_filled fs-5"></i>
                        <i class="vf-ic_fluent_caret_down_24_filled fs-5"></i>
                    </a>
                    <span class="span-separador"></span>
                    <a class="btn h-20 btn-ghost rounded-md flex-center rounded-8 py-3 px-1">
                        <i class="vf-ic_fluent_caret_down_24_filled fs-5"></i>
                    </a>
                </div>
                <div class="flex gap-1px bg-gray-200 rounded-16 px-2 py-1">
                    <a class="btn w-20 h-20 btn-ghost rounded-md flex-center rounded-3xl p-3">
                        <i class="vf-ic_fluent_arrow_reply_24_filled fs-5"></i>
                    </a>
                    <a class="btn w-20 h-20 btn-ghost rounded-md flex-center rounded-3xl p-3">
                        <i class="vf-ic_fluent_arrow_forward_24_filled fs-5"></i>
                    </a>
                </div>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 p-3">
                <div class="flex flex-wrap items-center gap-1">
                    <div class="flex">
                        <a type="button" class="btn btn-primary fw-600 flex shrink-0" style="border-radius: 8px 0px 0px 8px">
                            <span>Enviar</span>
                        </a>
                        <a type="button" class="btn btn-primary p-1 fw-600 flex shrink-0" style="border-radius: 0px 8px 8px 0px">
                            <i class="vf-ic_fluent_caret_down_24_filled"></i>
                        </a>
                    </div>
                    <a class="btn w-40 h-40 btn-ghost rounded-md flex-center mx-auto cursor-pointer">
                        <i class="ph ph-paperclip fs-8"></i>
                    </a>
                    <a class="btn w-40 h-40 btn-ghost rounded-md flex-center mx-auto cursor-pointer">
                        <i class="vf-ic_fluent_link_24_filled fs-8"></i>
                    </a>
                    <a class="btn w-40 h-40 btn-ghost rounded-md flex-center mx-auto cursor-pointer">
                        <i class="ph ph-image fs-8"></i>
                    </a>
                </div>

                <div class="flex gap-2">
                    <div class="fw-600 fs-3 flex justify-end items-center">
                        <span>Actualizado hace 1 minuto</span>
                    </div>
                    <a class="btn w-40 h-40 btn-danger rounded-md flex-center mx-auto cursor-pointer">
                        <i class="vf-ic_fluent_delete_24_filled fs-7"></i>
                    </a>
                </div>
            </div>
        </form>
    </aside>
</body>

</html>