[![Apoie no Ko-fi](https://img.shields.io/badge/Apoie_no_Ko--fi-FF5E5B?style=for-the-badge&logo=kofi&logoColor=white)](https://ko-fi.com/haydgi)

# T20 Hayd — Itens Superiores e Mágicos

Automação completa de **melhorias, encantos e materiais especiais** de itens do **Tormenta20** (Livro Básico, Ameaças de Arton, Heróis de Arton e Deuses de Arton) no FoundryVTT. Substitui a aba de aprimoramentos nativa por uma versão sem limite de slots e com preço automático.

## Requisitos

- FoundryVTT **v13** ou **v14**
- Sistema **Tormenta20** (1.5 no Foundry v13, 1.6 no Foundry v14)

## Instalação

Em *Configurar → Módulos Complementares → Instalar Módulo*, cole a URL do manifesto:

```
https://github.com/ahahayd/t20-hayd-itens/releases/latest/download/module.json
```

## Como usar

### Aplicar melhorias e encantos

Abra a ficha de um item físico (arma, armadura, equipamento…) e vá até a aba **Melhorias & Encantos**. Adicione quantos aprimoramentos quiser — não há limite de slots — e o preço do item é recalculado automaticamente a cada mudança.

Cada melhoria ou encanto aplicado pode ser **desativado individualmente** pelo botão ao lado dele: a automação para de agir (útil quando um efeito do jogo anula só aquele encanto, ou quando você prefere resolver na mão), mas o preço e as características do item continuam iguais. Desativar e reativar também atualiza a entrada para a versão mais recente do módulo.

### Escolher o poder ou a magia beneficiada

Melhorias e encantos que valem para um poder ou uma magia específica (Devotado, Conduíte, Diligente, Harmonizado, Sombria, Horrenda, Assassina…) mostram na aba uma caixa para escolher o poder ou a magia da ficha. Quando possível, o módulo já escolhe sozinho (Abençoar Arma, Prece de Combate, Escuridão, Ataque Furtivo). A redução de custo aparece no uso do poder ou da magia escolhida, e só nela.

### Materiais especiais

Os materiais especiais aparecem destacados visualmente na aba. Cada material tem efeitos diferentes conforme o tipo de item — arma, armadura leve, armadura pesada, escudo ou esotérico. O módulo escolhe o tipo certo sozinho, você pode trocá-lo na aba, e a lista só mostra os materiais que servem para aquele item.

### Automações de uso

- **Injeção Alquímica e Injetora:** carregue, veja e remova as doses pela própria aba. Ao carregar, o chat mostra o que entrou na arma; ao atacar, o cartão oferece a injeção.
- **Escudo Balístico:** guarda 2 balas. Marcar "Bala" ao atacar com o escudo gasta uma; sem balas a opção some até recarregar, pela aba ou pelo clique direito, com as balas do inventário.
- **Conjuradora:** guarde na arma uma magia da ficha, já com aprimoramentos, pagando o custo na hora. No ataque, um botão no cartão dispara a magia.
- **Dançarina:** solte a arma pelo botão direito nela ou pela aba. No início de cada turno, o chat pergunta se ela continua sustentada.
- **Frenética e Piedosa:** controles na aba para gastar PM, ajustar o bônus e ligar ou desligar o encanto, com registro no chat. A Piedosa também alterna pelo botão direito.
- **Sanguinária e Ressonante:** botões no cartão do ataque para aplicar ou agravar o sangramento e para a onda de choque psíquica.
- **Elétrica, Drenante e Infestada:** o raio, os PV temporários e o dano do enxame saem rolados no próprio cartão do ataque.
- **Anátema, Cantante, Corrosiva, Cuidadora e Gárgula:** os efeitos que atingem o alvo ou os aliados aparecem como botões de aplicar no cartão do chat.
- **Pena de Kraken e Assassina:** o crítico aumenta o dano da arma, e o Ataque Furtivo rola d8 e pode rolar de novo os resultados 1.

### Encantos em jogo

Cada encanto aparece onde o jogador vai procurar por ele:

- **Botão direito no item (ou na aba):** abrir e recolher as asas do Alado, soltar o escudo Animado, disfarçar o Ilusório, estender a proteção do Esmérico aos aliados, escalar com a Ancorada, ficar incorpóreo com o Etéreo e ofuscar com a Polida. Também saem daqui, sem abrir janela, os de usar na hora: Assustador, Hipnótico, Reluzente, Densa, Vórtice, Gélido, Abissal, Prístino, a rajada da Ciclônica, o canto da Cantante, a gárgula da Gárgula, a RD 10 da Cuidadora e a bola de fogo da Flamejante. Os que dependem da cena (Astuto, Zeloso, Égide, Estígio, Refletor, Reflexiva, Anulador, Resiliente, Purificador, Pulverizante e Nímbico) gastam o PM e avisam no chat o que acontece. O PM é descontado, o token mostra o que está ligado e o efeito acaba sozinho na hora certa. O escudo Animado sai da mão e continua somando na Defesa.
- **Dano próprio do item:** Relampejante, Incandescente, Abissal, Replicante, Flamejante e a armadura Espinhosa mostram uma linha embaixo do item na ficha, para rolar o dano quando quiser, sem gastar PM. A engrenagem troca o dado e o tipo do dano daquele item.
- **Fortificação:** o Fortificado, o Geomântico e a armadura ou o escudo de aço-rubi preenchem a Fortificação (%) das Resistências da ficha, campo do T20 Hayd GMTools. Vale a maior fonte.
- **Janela de rolagem:** Escorregadio, Ancorada, Enraizada, Resiliente, Purificador, Arremesso e Caçadora entram só na perícia ou no ataque certo. O bônus contra manobras do Escorregadio e da Enraizada aparece em Luta e no ataque corpo a corpo. Resistência a magia, necromancia, veneno ou frio (Abascanto, Abençoado, Prístino, Esmérico, Madeira Tollon e Cristal de Sol) é uma opção em Fortitude, Reflexos e Vontade, para marcar quando for o caso. Nas magias, Emergencial, Inquisidor, Traiçoeiro, Retaliador, Incriminador e Embusteiro só aparecem quando servem para aquela magia, e os que quase sempre valem já vêm marcados. Com o Khalmyrita, uma opção troca os dados da magia pela média.
- **Cartão do seu ataque ou magia:** Veloz faz o ataque extra, Brumosa dá a camuflagem, Sanguessuga dá os PV temporários, Abafador reduz a CD de quem falhou e Encadeado rola a metade do dano para o próximo alvo. Nímbico rola tudo de novo e mostra quantos PM isso custa, com um botão para gastá-los. Caridoso devolve o PM sozinho quando você ajuda um aliado.
- **Cartão de quem atacou você:** marcado como alvo, você vê a sua Defesa com a Égide e se o ataque ainda acerta, e pode ignorar o dano, mesmo que ele já tenha sido aplicado. Refletor, Reflexiva e Anulador respondem a magias, já com o custo certo. Zeloso oferece entrar na frente de um aliado ao lado.
- **Quando alguém se fere ou recebe uma condição:** Emergencial oferece a cura como reação no cartão de dano (ligue os cartões de dano nas configurações do sistema). Resiliente e Purificador oferecem repetir a resistência contra as condições que cobrem.
- **Sozinhos:** Fantasmagórico, Arbóreo, Reanimador, Luminescente e Geomântico põem a magia na ficha enquanto o item está equipado, ou dão o desconto a quem já a conhece. Compacto zera os espaços do item. Com o T20 Hayd GMTools, Acrobático e Sombrio já deixam desmarcada a penalidade de armadura em Acrobacia e em Furtividade.

Usos limitados a uma vez por rodada ou por cena são lembrados: na segunda vez o módulo avisa e pergunta, em vez de proibir. Desligar o encanto na aba para tudo o que ele faz.

### Atacar com o escudo

Quando um escudo entra numa ficha de personagem, aparece junto o ataque com ele ("Escudo leve (Arma)" ou "Escudo pesado (Arma)", Tormenta20, p. 152). Os dois ficam ligados: o ataque é equipado e desequipado com o escudo, troca de nome com ele e some quando o escudo sai da ficha. O ataque não pesa nem ocupa espaço.

As melhorias e encantos que valem no ataque, como Espinhoso, Esmagador e Balístico, ficam no escudo e são aplicados sozinhos quando você ataca com ele. Se o ataque for apagado, o escudo continua na ficha. Para trazê-lo de volta, clique com o botão direito no escudo e escolha **Criar ataque com o escudo**. O Mestre pode desligar essa função nas configurações do módulo.

### Itens avariados e destruídos

Clique com o botão direito num item da ficha para marcá-lo como **avariado** ou **destruído** (Ameaças de Arton, p. 375). A condição aparece ao lado do nome do item.

- **Avariado:** a arma tem –5 nos ataques, a armadura ou o escudo tem –5 na Defesa e a ferramenta tem –5 nos testes (marque o efeito na janela do teste, se o módulo não souber a perícia dela). O ataque com um escudo avariado também sofre a penalidade. Avariado de novo, o item é destruído.
- **Destruído:** o item é desequipado e não pode ser usado nem equipado. Isso também acontece quando os PV do item chegam a 0, como na manobra Quebrar do T20 Hayd GMTools.

Para resolver, use **Consertar** no mesmo menu ou na faixa da ficha do item. A janela já vem com o Ofício certo marcado, mas aceita qualquer perícia. O custo, um décimo do preço, sai das moedas do personagem mesmo se o teste falhar. O cartão no chat mostra o resultado e tem um botão para trocar entre sucesso e falha. **Consertar sem teste** pula a rolagem. O item consertado recupera os PV e volta a ser equipado, se o lugar dele ainda estiver livre. Aumentar os PV do item à mão também tira a condição. O Mestre pode desligar essa função nas configurações do módulo.

### Homebrews

O Mestre pode criar melhorias e encantos personalizados pelo editor de efeitos incluído, que ficam disponíveis na aba como qualquer aprimoramento oficial. O editor também ajusta as entradas oficiais. Entradas com automação avançada (escolha de poder ou magia, efeito oferecido no chat, rolagem extra) são marcadas com uma engrenagem, e essa automação é preservada ao salvar.

### Itens não identificados

Com o botão direito num item da ficha, o Mestre escolhe **Tornar não identificado**. O item ganha um nome genérico ("Arma não identificada", "Poção não identificada"...) e uma descrição para os jogadores, e eles deixam de ver melhorias, encantos, badges e efeitos do item. O item continua funcionando normalmente.

Para revelar, o Mestre usa **Tornar identificado** no mesmo menu ou na faixa que aparece no topo da ficha do item. O jogador dono do item pode clicar em **Tentar identificar** na ficha: escolhe a perícia (Misticismo vem marcada; Religião para itens divinos) e o resultado vai para o chat. Só o Mestre vê a CD (20 para itens mágicos menores, 25 para médios, 30 para maiores; Tormenta20, p. 121) e se o teste passou, e é ele quem decide identificar, com o botão no próprio cartão. Ao identificar, o nome e a descrição originais voltam e o chat avisa.

## Detalhes adicionais

- A aba nativa de aprimoramentos do sistema é substituída apenas visualmente — os dados do item continuam no formato padrão do Tormenta20.

---

## ❤️ Apoio e Comissões

Este módulo é totalmente gratuito. Se você gosta de usá-lo e quiser apoiar seu desenvolvimento, qualquer contribuição é muito bem-vinda!

### ☕ Ko-fi

Você pode apoiar meu trabalho pelo Ko-fi:

[![Apoie no Ko-fi](https://img.shields.io/badge/Apoie_no_Ko--fi-FF5E5B?style=for-the-badge&logo=kofi&logoColor=white)](https://ko-fi.com/haydgi)

### 🇧🇷 Pix

Se preferir, você também pode apoiar diretamente via Pix.

**Chave Pix aleatória:**

`a8baae96-f4d1-48a5-af25-45bf419fb0fb`

<p align="center">
  <img src="assets/qrcode.png" alt="QR Code Pix" width="220">
</p>

### 🛠️ Comissões

Aceito comissões para desenvolvimento de **módulos personalizados para Foundry VTT**, para Tormenta20 e vários outros sistemas.

Também aceito comissões de **mesas de RPG**, conduzindo sua campanha ou one-shot como mestre.

Se tiver interesse em contratar uma comissão, ou quiser mandar um pedido ou sugestão de funcionalidade, fale comigo direto pelo Discord `xddyahaha`.

<p align="center">
  <sub>Todo apoio é opcional e ajuda a continuar desenvolvendo e mantendo meus módulos para Foundry VTT. ❤️</sub>
</p>

## Aviso

Módulo não oficial, criado por fã, sem afiliação com a Jambô Editora ou com os autores de Tormenta20.
