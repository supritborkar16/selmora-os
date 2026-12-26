# Your shell settings. Change what you like.
[[ $- == *i* ]] || return
HISTSIZE=5000 HISTFILESIZE=10000 HISTCONTROL=ignoreboth
shopt -s histappend checkwinsize autocd globstar
PROMPT_COMMAND='history -a'
PS1='\[\e[45;30m\] kit \[\e[0m\] \[\e[36m\]\w\[\e[0m\] '
alias ls='ls --color=auto --group-directories-first' ll='ls -lh' la='ls -A' grep='grep --color=auto'
export EDITOR=nano
. /usr/share/bash-completion/bash_completion 2>/dev/null
kit fetch
