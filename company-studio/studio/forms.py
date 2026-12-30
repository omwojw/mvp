import re

from django import forms

from .models import Inquiry


class InquiryForm(forms.ModelForm):
    website = forms.CharField(required=False)  # 사람에게 보이지 않는 칸. 자동 등록 프로그램만 채운다.
    agree = forms.BooleanField(label="상담을 위해 이름과 연락처를 수집하는 데 동의합니다. 상담이 끝나고 1년 뒤 삭제합니다.", error_messages={"required": "개인정보 수집에 동의해 주세요."})

    class Meta:
        model = Inquiry
        fields = ["name", "phone", "kind", "place", "budget", "message"]
        widgets = {"message": forms.Textarea(attrs={"rows": 5}), "phone": forms.TextInput(attrs={"placeholder": "010-0000-0000"}), "budget": forms.TextInput(attrs={"placeholder": "예: 5억원 안팎"})}

    def clean_phone(self):
        n = re.sub(r"\D", "", self.cleaned_data["phone"])
        if not re.fullmatch(r"0\d{8,10}", n):
            raise forms.ValidationError("연락처를 다시 확인해 주세요.")
        return self.cleaned_data["phone"]
