# Norsk Player

## Aplicativo Android nativo

O cliente Android instalável fica em android/. Ele usa Media3 e um serviço de reprodução em segundo plano, com controles de mídia do Android. O servidor Node descrito abaixo fornece o acervo.

Instale o APK Android fornecido na versão do projeto. Inicie start.cmd no PC e informe no aplicativo o endereço local exibido no terminal. O telefone e o PC precisam estar na mesma rede.

Para compilar o APK, abra android/ no Android Studio ou execute gradlew.bat assembleDebug dentro dessa pasta com o Android SDK 36 e um JDK compatível. O APK de depuração é gerado em android/app/build/outputs/apk/debug/app-debug.apk.

Player doméstico de músicas e vídeos com interface responsiva em português. O servidor lê os arquivos existentes e transmite a mídia ao navegador. Nenhum arquivo do acervo é movido ou copiado.

## Iniciar no Windows

1. Instale o Node.js 22 ou superior.
2. Abra esta pasta e execute start.cmd. Na primeira execução, o script instala as dependências.
3. Aguarde a mensagem de inicialização. A primeira leitura do acervo pode levar algum tempo.
4. No PC, abra http://localhost:4173.
5. No telefone conectado à mesma rede doméstica, abra no navegador um dos endereços locais exibidos no terminal. Mantenha o PC e o servidor ligados.

O servidor fica disponível na rede local. Use-o em uma rede doméstica de confiança. Os arquivos pessoais de VIDEOS também aparecem no acervo compartilhado com os dispositivos que conseguem acessar o servidor.

## Pastas

Por padrão, o servidor lê as pastas MUSIC e VIDEOS dentro de Desktop\SELFHOST na pasta pessoal do usuário atual. Para outro local, defina SELFHOST_DIR antes de iniciar, apontando para a pasta que contém MUSIC e VIDEOS. A variável PORT altera a porta padrão 4173.

A navegação por pastas usa a estrutura real. Para músicas, o primeiro nível da pasta representa o artista quando disponível. Títulos, álbuns, capas e gêneros vêm dos metadados dos arquivos. library-overrides.json fornece gêneros de reserva para artistas sem tags de gênero. Edite o arquivo e reinicie o servidor para aplicar alterações de gênero.

## Reprodução

Há busca, filtros de música e vídeo, navegação por pastas, artistas e gêneros, playlists persistentes, fila, reprodução aleatória, avanço e controles de posição. Crie uma playlist e use o botão + ao lado de uma mídia para adicioná-la. As playlists ficam em data/playlists.json.

O áudio é reproduzido continuamente pelo elemento de áudio do navegador e integrado à Media Session quando disponível. Para vídeos, o servidor gera uma faixa de áudio com FFmpeg e a imagem é sincronizada no player. Vídeos silenciosos recebem uma faixa silenciosa durante a reprodução. Ao minimizar, o áudio continua quando o navegador e o sistema permitem reprodução em segundo plano. O sistema pode suspender páginas, especialmente no iOS. Para garantia de reprodução em segundo plano em todos os aparelhos, será necessária uma versão nativa específica para o sistema móvel. O vídeo visível depende dos codecs suportados pelo navegador.

A interface inclui manifesto e service worker para instalação como aplicativo web quando o navegador oferecer suporte. A instalação e o service worker normalmente exigem contexto seguro. Em HTTP na rede local, use o navegador diretamente. A biblioteca permanece no PC e requer conexão com o servidor para reprodução.

## Desenvolvimento

Execute npm ci e npm start. Execute npm test para os testes de integração. O pacote ffmpeg-static fornece o executável usado para áudio dos vídeos. Não inclua node_modules ou data no controle de versão.
